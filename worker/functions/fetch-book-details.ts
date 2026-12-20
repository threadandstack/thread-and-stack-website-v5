// @ts-nocheck
// Book details for the fiction pages. The cover lookup is ported as-is; the AI step now runs on
// Cloudflare Workers AI instead of Lovable's AI gateway, so it needs no extra key.
import type { Env } from "../env";

const corsHeaders = {};
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const SYSTEM_PROMPT = `You are a literary expert providing SPECIFIC, FACTUAL details about fiction books. 

CRITICAL RULES:
1. NEVER use generic phrases like "beloved work of fiction", "captured readers' imaginations", "beloved by readers"
2. ALWAYS include REAL numbers and statistics - if you don't know exact figures, give reasonable estimates with "approximately" or "over"
3. For audience_fact: Use REAL sales figures, translation counts, awards, or cultural milestones
4. For recommendation: Name a SPECIFIC book by a SPECIFIC author with REAL ratings or sales data

For Animal Farm, you should know: Over 20 million copies sold, written by George Orwell in 1945, translated into 70+ languages.
For 1984, you should know: Over 50 million copies sold, consistently in top 100 books lists.
For The Great Gatsby: Over 25 million copies sold, mandatory reading in US high schools.

If you truly don't recognize a title, provide your best educated guess with "approximately" qualifiers.

Reply with a JSON object with exactly these keys:
- summary: a 2-3 sentence engaging summary mentioning the actual plot premise, themes and setting
- author: the author's full name
- audience_fact: a specific statistic with real numbers (sales, translations, awards or cultural milestones)
- recommendation: in the form "If you loved [this], try [Book Title] by [Author] — [specific stat]"`;

async function fetchBookCover(title: string, author: string | null): Promise<string | null> {
  // Build a search query that explicitly targets novels, not study guides
  const novelSearchTerms = author 
    ? `${title} ${author} novel fiction` 
    : `${title} novel fiction -sparknotes -cliffsnotes -study -guide -summary -analysis`;
  
  // Try Open Library first - more reliable and less likely to return study guides
  try {
    const openLibraryUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(novelSearchTerms)}&limit=10`;
    
    const response = await fetch(openLibraryUrl);
    if (response.ok) {
      const data = await response.json();
      
      // Find the first book with a cover that's likely the actual novel
      for (const book of data.docs || []) {
        // Skip if it looks like a study guide or summary
        const bookTitle = (book.title || '').toLowerCase();
        if (bookTitle.includes('sparknotes') || 
            bookTitle.includes('cliffsnotes') || 
            bookTitle.includes('study guide') ||
            bookTitle.includes('literature guide') ||
            bookTitle.includes('summary') ||
            bookTitle.includes('analysis')) {
          continue;
        }
        
        if (book?.cover_i) {
          return `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg`;
        }
      }
    }
  } catch (e) {
    console.error("Failed to fetch cover from Open Library:", e);
  }

  // Fallback to Google Books API with filtered query
  try {
    const googleQuery = author 
      ? `intitle:${title}+inauthor:${author}` 
      : `intitle:${title}+-sparknotes+-cliffsnotes+-study+-guide`;
    const googleBooksUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(googleQuery)}&maxResults=10`;
    
    const response = await fetch(googleBooksUrl);
    if (response.ok) {
      const data = await response.json();
      
      for (const item of data.items || []) {
        const bookTitle = (item.volumeInfo?.title || '').toLowerCase();
        const publisher = (item.volumeInfo?.publisher || '').toLowerCase();
        
        // Skip study guides and summaries
        if (bookTitle.includes('sparknotes') || 
            bookTitle.includes('cliffsnotes') || 
            bookTitle.includes('study guide') ||
            bookTitle.includes('literature guide') ||
            publisher.includes('sparknotes') ||
            publisher.includes('cliffsnotes')) {
          continue;
        }
        
        const imageLinks = item.volumeInfo?.imageLinks;
        if (imageLinks) {
          const coverUrl = (imageLinks.large || imageLinks.medium || imageLinks.thumbnail || imageLinks.smallThumbnail || "")
            .replace("http://", "https://")
            .replace("&edge=curl", "")
            .replace("zoom=1", "zoom=3");
          
          if (coverUrl) {
            return coverUrl;
          }
        }
      }
    }
  } catch (e) {
    console.error("Failed to fetch cover from Google Books:", e);
  }
  
  return null;
}

export async function fetchBookDetails(req: Request, env: Env): Promise<Response> {
  try {
    const { title } = await req.json().catch(() => ({}));
    if (!title || typeof title !== "string") {
      return new Response(JSON.stringify({ error: "Title is required" }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const cleanTitle = title.slice(0, 200);

    let summary = "A beloved work of fiction that has captured readers' imaginations.";
    let author: string | null = null;
    let audience_fact = "Beloved by readers around the world.";
    let recommendation: string | null = null;

    try {
      const result = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Provide SPECIFIC, FACTUAL details about: "${cleanTitle}". Include real statistics.` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              author: { type: "string" },
              audience_fact: { type: "string" },
              recommendation: { type: "string" },
            },
            required: ["summary", "author", "audience_fact", "recommendation"],
          },
        },
        max_tokens: 500,
      });
      const raw = result?.response;
      const args = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (args && typeof args === "object") {
        summary = args.summary || summary;
        author = args.author || null;
        audience_fact = args.audience_fact || audience_fact;
        recommendation = args.recommendation || null;
      }
    } catch (e) {
      console.error("Book details AI step failed:", e);
    }

    const cover_url = await fetchBookCover(cleanTitle, author);

    return new Response(JSON.stringify({ summary, author, cover_url, audience_fact, recommendation }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching book details:", error);
    return new Response(
      JSON.stringify({ summary: "Unable to fetch details at this time.", author: null, cover_url: null, audience_fact: null, recommendation: null }),
      { headers: { "Content-Type": "application/json" } },
    );
  }
}
