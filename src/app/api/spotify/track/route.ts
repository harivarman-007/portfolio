import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Same technique as the playlist route: read Spotify's public embed page's
// `__NEXT_DATA__` payload. For a single track this also conveniently
// includes Spotify's own extracted "visual identity" colors — the same
// accent/text colors Spotify uses to theme its own embed player — so we
// can theme our UI per-song without doing our own image color sampling.
const NEXT_DATA_RE =
  /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/;

interface RgbColor {
  red: number;
  green: number;
  blue: number;
}

function toRgbString(c?: RgbColor | null): string | null {
  if (!c) return null;
  return `rgb(${c.red}, ${c.green}, ${c.blue})`;
}

export interface TrackDetailsDTO {
  id: string;
  title: string;
  artist: string;
  durationMs: number;
  cover: string;
  accent: string | null;
  textColor: string | null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const res = await fetch(`https://open.spotify.com/embed/track/${id}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Spotify embed request failed with status ${res.status}`);
    }

    const html = await res.text();
    const match = html.match(NEXT_DATA_RE);
    if (!match) {
      throw new Error("Could not find track data in the Spotify embed page");
    }

    const data = JSON.parse(match[1]);
    const entity = data?.props?.pageProps?.state?.data?.entity;

    if (!entity || entity.type !== "track") {
      throw new Error("Unexpected Spotify embed response shape");
    }

    const images: { url: string; maxWidth: number }[] =
      entity.visualIdentity?.image ?? [];
    const cover = [...images].sort((a, b) => b.maxWidth - a.maxWidth)[0]?.url ?? "";

    const dto: TrackDetailsDTO = {
      id,
      title: entity.name ?? "Untitled",
      artist:
        (entity.artists ?? [])
          .map((a: { name: string }) => a.name)
          .join(", ") || "Unknown artist",
      durationMs: entity.duration ?? 0,
      cover,
      accent: toRgbString(entity.visualIdentity?.backgroundBase),
      textColor: toRgbString(entity.visualIdentity?.textBase),
    };

    return NextResponse.json(dto);
  } catch (err) {
    console.error("[spotify track]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
