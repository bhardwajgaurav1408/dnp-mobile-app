import React from "react";
import { DnpAppShell } from "@/components/app/DnpAppShell";
import { fetchEditions, getIstDateInfo } from "@/lib/editions";
import { fetchMarketFeed } from "@/lib/markets";
import { fetchMetroWeather } from "@/lib/weather";
import { fetchChannelVideos } from "@/lib/youtube";

export const revalidate = 180;

export default async function HomePage() {
  const [editions, marketFeed, weather, videos] = await Promise.all([
    fetchEditions(),
    fetchMarketFeed(),
    fetchMetroWeather(),
    fetchChannelVideos(),
  ]);

  const { istDateKey, istDateLabel } = getIstDateInfo();

  return (
    <DnpAppShell
      initialEditions={editions}
      initialMarketFeed={marketFeed}
      initialWeather={weather}
      initialVideos={videos}
      istDateKey={istDateKey}
      istDateLabel={istDateLabel}
    />
  );
}
