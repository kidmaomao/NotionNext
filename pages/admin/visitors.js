// Serve a static 404 for bookmarks to the retired visitor dashboard.
export function getStaticProps() {
  return { notFound: true }
}

export default function RetiredVisitorDashboard() {
  return null
}
