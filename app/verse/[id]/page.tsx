import { notFound, permanentRedirect } from "next/navigation";
import { getVerseById } from "@/lib/content";
import { versePath } from "@/lib/seo";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /verse/<permanent-id> always lands on the canonical reference URL. */
export default async function ById({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  const v = await getVerseById(id);
  if (!v) return notFound();
  permanentRedirect(versePath(v.slug, v.chapter_no, v.verse_no));
}
