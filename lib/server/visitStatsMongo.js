import { MongoClient } from 'mongodb'

let clientPromise
let clientUri
let indexPromise
let indexDatabase

async function getStore(uri, database) {
  if (!clientPromise || clientUri !== uri) {
    clientUri = uri
    const client = new MongoClient(uri, {
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 4000,
      connectTimeoutMS: 4000,
      // 批量写入会重复解析继承选项；用 socket 超时避免与事务总超时冲突。
      socketTimeoutMS: 5000
    })
    clientPromise = client.connect().catch(async error => {
      clientPromise = null
      indexPromise = null
      await client.close()
      throw error
    })
    indexPromise = null
  }
  const client = await clientPromise
  const db = client.db(database)
  const counters = db.collection('visit_stats_counters')
  const windows = db.collection('visit_stats_windows')
  const rates = db.collection('visit_stats_rates')
  if (!indexPromise || indexDatabase !== database) {
    indexDatabase = database
    indexPromise = Promise.all([
      windows.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      rates.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    ]).catch(error => {
      indexPromise = null
      throw error
    })
  }
  await indexPromise
  return { client, counters, windows, rates }
}

async function checkRate(rates, id, limit, now) {
  let result
  try {
    result = await rates.findOneAndUpdate(
      { _id: id },
      {
        $inc: { hits: 1 },
        $setOnInsert: { expiresAt: new Date(now + 120000) }
      },
      { upsert: true, returnDocument: 'after' }
    )
  } catch (error) {
    if (error.code !== 11000) throw error
    result = await rates.findOneAndUpdate(
      { _id: id },
      { $inc: { hits: 1 } },
      { returnDocument: 'after' }
    )
  }
  return result && result.hits <= limit
}

async function readArticleCounter(counters, id, session) {
  const article = await counters.findOne(
    { _id: id },
    { session, projection: { pv: 1 } }
  )
  return article?.pv ?? 0
}

export async function readMongoArticleViews(config, articleId) {
  const { counters } = await getStore(config.uri, config.database)
  return readArticleCounter(counters, articleId)
}

export async function recordMongoArticleView(
  config,
  ids,
  visitor,
  network,
  now
) {
  const store = await getStore(config.uri, config.database)
  const minute = Math.floor(now / 60000)
  // 限流操作在事务外且互相独立，可以同时执行。
  const [allowed, networkAllowed] = await Promise.all([
    checkRate(
      store.rates,
      `${config.prefix}:visitor:${visitor}:${minute}`,
      60,
      now
    ),
    checkRate(
      store.rates,
      `${config.prefix}:network:${network}:${minute}`,
      240,
      now
    )
  ])
  if (!allowed || !networkAllowed) return 'rate_limited'

  const previous = await store.windows.findOne({ _id: ids.window })
  // 已完成的访问无需再次开启事务；首次访问仍在事务中重新检查窗口。
  if (previous && previous.expiresAt.getTime() > now) {
    return readArticleCounter(store.counters, ids.article)
  }
  const session = store.client.startSession()
  try {
    // 并发首次写入可能得到重复键错误，需要重试整个事务。
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await session.withTransaction(
          async () => {
            const recent = await store.windows.findOne(
              { _id: ids.window },
              { session }
            )
            if (recent && recent.expiresAt.getTime() > now) {
              return readArticleCounter(store.counters, ids.article, session)
            }
            await store.windows.updateOne(
              { _id: ids.window },
              { $set: { expiresAt: new Date(now + 300000) } },
              { upsert: true, session }
            )
            const article = await store.counters.findOneAndUpdate(
              { _id: ids.article },
              { $inc: { pv: 1 } },
              { upsert: true, returnDocument: 'after', session }
            )
            return article.pv
          },
          {
            readConcern: { level: 'snapshot' },
            writeConcern: { w: 'majority' },
            timeoutMS: 4500
          }
        )
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error
      }
    }
  } finally {
    await session.endSession()
  }
}
