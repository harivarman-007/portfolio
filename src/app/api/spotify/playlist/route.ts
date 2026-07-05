import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// https://open.spotify.com/playlist/1RSc3f717PbbDDniV3HBOn
const DEFAULT_PLAYLIST_ID = "1RSc3f717PbbDDniV3HBOn";

// Spotify's public embed page ships a Next.js `__NEXT_DATA__` payload with
// the full playlist + track list already resolved server-side. It requires
// no login, no Client ID/Secret, and works on Free accounts — unlike the
// official Web API, which now requires Spotify Premium to enable.
// This is undocumented (we're reading Spotify's own embed page's data
// island rather than a stable public API), so it could break if Spotify
// changes that page's internal structure.
const NEXT_DATA_RE =
  /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/;

export interface PlaylistTrackDTO {
  id: string;
  uri: string;
  title: string;
  artist: string;
  durationMs: number;
}

interface EmbedTrackListItem {
  entityType?: string;
  uri?: string;
  title?: string;
  subtitle?: string;
  duration?: number;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const playlistId = searchParams.get("id") || DEFAULT_PLAYLIST_ID;

    const res = await fetch(
      `https://open.spotify.com/embed/playlist/${playlistId}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        cache: "no-store",
      },
    );

    if (!res.ok) {
      throw new Error(`Spotify embed request failed with status ${res.status}`);
    }

    const html = await res.text();
    const match = html.match(NEXT_DATA_RE);
    if (!match) {
      throw new Error("Could not find playlist data in the Spotify embed page");
    }

    const data = JSON.parse(match[1]);
    const entity = data?.props?.pageProps?.state?.data?.entity;

    if (
      !entity ||
      entity.type !== "playlist" ||
      !Array.isArray(entity.trackList)
    ) {
      throw new Error("Unexpected Spotify embed response shape");
    }

    const tracks: PlaylistTrackDTO[] = (
      entity.trackList as EmbedTrackListItem[]
    )
      .filter((t) => t.entityType === "track" && t.uri && t.title)
      .map((t) => ({
        id: String(t.uri).split(":").pop() ?? "",
        uri: t.uri as string,
        title: t.title as string,
        artist: t.subtitle || "Unknown artist",
        durationMs: t.duration ?? 0,
      }));

    return NextResponse.json({ playlistName: entity.name, tracks });
  } catch (err) {
    console.error("[spotify playlist]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    );
  }
}
