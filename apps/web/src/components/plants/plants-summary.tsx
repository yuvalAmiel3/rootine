// TODO(you): show a summary line like "6 plants · 3 rooms" (it renders nothing for now).
//
// Hints:
//  - The numbers must not change when a search or a room filter is active, so they cannot come
//    from the filtered list on the Home screen. usePlants() with no arguments is the whole
//    collection. It has the same cache entry as the unfiltered Home list, so it is free
//    when nothing is filtered. useRooms() gives the rooms.
//  - Why not add up the rooms' plantCount for the plant total? Think about a plant with no room.
//  - Show nothing until both queries have data (no "0 plants" flash while loading), and nothing
//    if either failed: this line is a nice-to-have, never an error message.
//  - Singular and plural: "1 plant · 1 room", "0 rooms". Write a tiny helper instead of two
//    copies of the same ternary.
//  - It is a normal component: call the hooks inside it, return JSX like
//    <p className="text-sm text-muted-foreground">...</p>.
export function PlantsSummary() {
  return null;
}
