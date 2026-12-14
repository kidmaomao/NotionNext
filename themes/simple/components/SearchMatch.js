export default function SearchMatch({ text, keyword }) {
  if (!keyword || !text) return text
  const start = text.toLowerCase().indexOf(keyword.toLowerCase())
  if (start < 0) return text
  const end = start + keyword.length
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}
