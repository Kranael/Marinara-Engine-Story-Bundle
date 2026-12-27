import { useLayoutEffect, useRef } from "react";
import { useUIStore } from "../../../stores/ui.store";
import { useShipDaytime, useShipStyle } from "../../../stores/ship-daytime.store";
import { drawRoom, ROOMS, type Room, type RoomName } from "./room-scene";

const isRoom = (panel: string): panel is RoomName => (ROOMS as readonly string[]).includes(panel);

/** In the Ship style a side panel starts with its room below deck. */
export function ShipRoom({ panel }: { panel: string }) {
  const ship = useShipStyle();
  return ship && isRoom(panel) ? <RoomPicture key={panel} name={panel} /> : null;
}

function RoomPicture({ name }: { name: RoomName }) {
  const daytime = useShipDaytime();
  const quiet = useUIStore((state) => state.reduceAmbientEffects);
  const canvas = useRef<HTMLCanvasElement>(null);
  const room = useRef<Room | null>(null);
  const first = useRef(daytime);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const drawn = drawRoom(canvas.current, name, first.current, quiet);
    room.current = drawn;
    return () => {
      drawn.stop();
      room.current = null;
    };
  }, [name, quiet]);
  useLayoutEffect(() => {
    first.current = daytime;
    room.current?.daytime(daytime);
  }, [daytime]);
  return (
    <div className="ship-room" aria-hidden="true">
      <canvas ref={canvas} data-testid={`ship-room-${name}`} />
    </div>
  );
}
