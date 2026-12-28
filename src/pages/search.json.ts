import { getCollection } from "astro:content";

// 只索引已发布在博客中的文字，保留正文里的代码和图片说明。
export async function GET() {
  const posts = await getCollection("blog");
  const records = posts.sort((a, b) => +b.data.pubDate - +a.data.pubDate).map(({ id, data, body }) => ({
    url: "/blog/" + id + "/",
    title: data.title,
    tags: data.tags,
    date: data.pubDate.toISOString().slice(0, 10),
    week: data.week,
    description: data.description,
    text: (body ?? "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/!?\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#{1,6}\s+|^~~~\w*|<\/?(?:details|summary)>/gm, "")
      .replace(/^\x60{3}\S*|\x60|\*\*/gm, "")
      .replace(/\s+/g, " ").trim(),
  }));
  return Response.json(records);
}
