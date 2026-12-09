// Canonical Chinese names from the Gear R149 catalog, paired with the wiki upstream aliases.
const toLegacy = {
  桦纹: '贝赫',
  楸纹: '路易斯',
  桤纹: '费恩',
  柳纹: '萨尔',
  蜡纹: '宁',
  楂纹: '乌赫',
  橡纹: '达尔',
  青纹: '蒂讷',
  榛纹: '科尔',
  藤纹: '凯尔特',
  葡纹: '穆因',
  藤萝纹: '戈尔特',
  李纹: '盖塔尔',
  荆纹: '斯特拉夫',
  骨纹: '鲁伊斯',
  杉纹: '艾尔姆',
  棘纹: '昂',
  楠纹: '乌尔',
  杨纹: '埃达德',
  黄纹: '伊达德',
  紫杉纹: '埃巴德',
  纺纹: '奥尔',
  冬纹: '伊兰德',
  苹纹: '伊芬',
  双枝纹: '埃曼科尔',
  丛纹: '佩赫'
}
const toOfficial = Object.fromEntries(
  Object.entries(toLegacy).map(([official, legacy]) => [legacy, official])
)
const officialNames = new RegExp(Object.keys(toLegacy).join('|'), 'g')
// The old names 宁 and 昂 can also occur inside unrelated Chinese words.
const legacyNames = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' +
    Object.keys(toOfficial).join('|') +
    ')(?![\\p{L}\\p{N}])',
  'gu'
)

export function upstreamOghamWordNames(query) {
  return query.replace(officialNames, word => toLegacy[word])
}

export function localizeOghamWordNames(text) {
  return typeof text === 'string'
    ? text
        .replace(legacyNames, word => toOfficial[word])
        .replaceAll('组合符文：', '所需欧甘文字：')
    : text
}
