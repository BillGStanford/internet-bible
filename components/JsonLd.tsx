export function JsonLd({ data }: { data: unknown }) {
  // "<" is escaped so verse text can never close the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
