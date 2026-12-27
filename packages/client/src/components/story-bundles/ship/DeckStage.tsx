import { useLayoutEffect, useRef, useState } from "react";
import { Play, Plug, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ASSISTANT_NAME } from "@marinara-engine/shared";
import { usePrefetchChatMessages } from "../../../hooks/use-chats";
import type { RecentChat } from "../../../hooks/use-recent-chats";
import { requestProfessorMariOpen } from "../../../lib/professor-mari-open";
import { getAvatarCropStyle } from "../../../lib/utils";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import { useShipDaytime } from "../../../stores/ship-daytime.store";
import { ContentRatingBadge } from "../ContentRatingBadge";
import { type Berth, type Deck, drawDeck } from "./deck-scene";

/**
 * Home of the Ship style: the deck, with the last story hanging ready to be continued. The crates are the user's worlds,
 * the sails are set while a story is under way, and the sailor answers when she is spoken to.
 */
export function DeckStage({
  worlds,
  last,
  loading,
  onConnectModel,
  onCreate,
}: {
  worlds: number;
  last: RecentChat | undefined;
  loading: boolean;
  onConnectModel: (() => void) | null;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const daytime = useShipDaytime();
  const canvas = useRef<HTMLCanvasElement>(null);
  const deck = useRef<Deck | null>(null);
  const quiet = useUIStore((state) => state.reduceAmbientEffects);
  const underWay = last !== undefined;
  const now = useRef({ daytime, cargo: worlds, underWay });
  useLayoutEffect(() => {
    now.current = { daytime, cargo: worlds, underWay };
  });
  const [berth, setBerth] = useState<Berth | null>(null);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const drawn = drawDeck(canvas.current, setBerth, now.current, quiet);
    deck.current = drawn;
    return () => {
      drawn.stop();
      deck.current = null;
    };
  }, [quiet]);
  useLayoutEffect(() => deck.current?.daytime(daytime), [daytime]);
  useLayoutEffect(() => deck.current?.cargo(worlds), [worlds]);
  useLayoutEffect(() => deck.current?.underWay(underWay), [underWay]);

  return (
    <section className="ship-deck" data-testid="ship-deck" data-under-way={underWay || undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      {berth && (
        <button
          type="button"
          className="ship-mate"
          data-testid="ship-mate"
          style={{ left: berth.x, top: berth.y, height: berth.height }}
          aria-label={t("storyBundles.ship.talk", { name: ASSISTANT_NAME })}
          title={t("storyBundles.ship.talk", { name: ASSISTANT_NAME })}
          onClick={() => requestProfessorMariOpen()}
        >
          <span className="ship-mate-idle" />
          <img src="/sprites/assistant/pose-wave.webp" alt="" draggable={false} />
        </button>
      )}
      {!loading &&
        (last ? (
          <LastStory last={last} />
        ) : (
          <div className="ship-poster" data-testid="ship-poster">
            <div className="ship-poster-text">
              <h2>{t("storyBundles.ship.welcome")}</h2>
              <p>{t(worlds > 0 ? "storyBundles.ship.pickWorld" : "storyBundles.ship.noCargo")}</p>
              {onConnectModel ? (
                <button type="button" className="ship-go" onClick={onConnectModel}>
                  <Plug size="1rem" aria-hidden />
                  {t("home.connectModel.cta")}
                </button>
              ) : (
                worlds === 0 && (
                  <button type="button" className="ship-go" onClick={onCreate}>
                    <Plus size="1rem" aria-hidden />
                    {t("storyBundles.home.newWorld")}
                  </button>
                )
              )}
            </div>
          </div>
        ))}
    </section>
  );
}

function LastStory({ last: { chat, latestMessage, bundle, picture, rating, when } }: { last: RecentChat }) {
  const { t } = useTranslation();
  const setActiveChatId = useChatStore((state) => state.setActiveChatId);
  const prefetchChatMessages = usePrefetchChatMessages();
  return (
    <div className="ship-poster" data-testid="ship-poster">
      {picture && (
        <div className="ship-cover">
          <img src={picture.src} alt="" style={bundle ? undefined : getAvatarCropStyle(picture.crop)} />
        </div>
      )}
      <div className="ship-poster-text">
        <span className="ship-facts">
          {rating && <ContentRatingBadge rating={rating} className="px-2 py-0.5 text-[0.625rem]" />}
          {[t(`home.recentChats.mode.${chat.mode}`), when].filter(Boolean).join(" · ")}
        </span>
        <h2 title={chat.name}>{chat.name}</h2>
        {bundle && bundle.name !== chat.name && <p className="ship-world">{bundle.name}</p>}
        <p>{latestMessage?.content || t("home.recentChats.noPreview")}</p>
        <button
          type="button"
          className="ship-go"
          data-testid={`home-continue-${chat.id}`}
          onClick={() => setActiveChatId(chat.id)}
          onPointerDown={() => prefetchChatMessages(chat.id)}
        >
          <Play size="1rem" fill="currentColor" aria-hidden />
          {t("storyBundles.home.continue")}
        </button>
      </div>
    </div>
  );
}
