# Lunch Rush: walkable shop design

Agreed direction (Dec 2026); layout approved at rev 13. Supersedes the tap-only 0.1.0a layout. Wireframes: [floor](mockups/floor.png) (source: [floor.html](mockups/floor.html)), [slicer screen](mockups/slicer.png). These are free grey-box wireframes; no art has been generated.

## Story
You play **Yina**, a professional restaurant gap filler. Restaurants that get slammed at lunch hire her for the rush, 11 AM to 2 PM. Each restaurant is a new gig; Cali Mike's is the first.

**Yina's look** (based on a real person; the owner's reference photo is kept out of this public repo):
- Charcoal-grey scrubs, V-neck top and pants, at every restaurant. That's her thing: she shows up in scrubs, not the house uniform.
- Dark hair with a purple tint, pulled back in a low bun with loose strands at the front.
- Round thin-rimmed glasses, a small nose stud and earrings.
- Chunky pale-pink sneakers, a black smartwatch and a red string bracelet.
- Optional props: a big black tumbler and a lanyard of keychains clipped to her pocket. A canvas tote for the title screen, with no brand logos.
- Grey-box sprite uses this palette now (`YINA` in `src/client/shop/draw.ts`). Generated art waits for an approved mockup, like all art.

## Platform and controls
- **Desktop browser only.** No phone layout.
- **2.5D**, 3/4 top-down, camera behind the worker; customers on the far side of the counter.
- **WASD** walks in 8 directions. The **action key** (default **F**, rebindable on the pause screen) enters and leaves the station you're standing at; a click on that station also opens it. **Mouse** (click, drag) does the work inside. **Esc** also leaves. WASD does nothing while a station is open.
- The clock keeps running inside station screens.
- You carry one thing at a time.

## Cali Mike's floor plan (true to a real sub shop)
- **Entrance:** in the right wall, near the top. Customers walk left through the dining room to the order spot.
- **Dining:** larger tables sit flush against the walls, evenly spaced. Top wall: 2 four-seat + 2 two-seat, turned so the chairs are on the sides. Right wall (bottom right): 1 four-seat + 1 two-seat.
- **RTD bottle cooler:** top-left corner. Guests help themselves; you refill it.
- **The line (L-shaped counter):** left to right: flap (left end, your way out to the dining side) → **deli case** (large; it's also the order spot, where you take orders and grab meat and cheese) → bread board → slicer → toppings / Cali Way → wrap → register. The counter then turns down the right side: a long **pick-up counter**, then a compact self-serve **fountain** built into the counter, running down to the back wall. The back wall is the bottom edge of the shop.
- **Chip rack:** a thin wire rack flush against the front of the counter, in front of the toppings (as in real shops). Guests grab chips; you refill it.
- **Back wall** (left to right): hot station (flat-top grill), back stock (chip boxes, RTD cases, cups), bread rack, bag counter (bags and holds online orders).
- No sink; no ticket printer.

## Orders
- **Walk-in:** customers line up at the deli case. You talk to the one in front (E) and they tell you only the **size and sandwich** (and bread); the ticket joins the queue at the top of the screen. They then **move down the line** alongside their sub as you work on it.
- **Toppings are ordered at the topping counter:** when their sub reaches toppings, you ask them there and they tell you what they want (e.g. "Cali Way, no onion").
- **Online:** arrive at a rate set by the level, tagged ONLINE in the queue, each with a promised pick-up time. Make it, wrap it and bag it at the bag counter, where finished online orders are held. Online customers queue at the pick-up counter; you fetch their bag from the bag counter and hand it over. Have it bagged by the pick-up time. Turnaround times to be tuned.
- **Hand-off (walk-in):** they pay at the register and get their sub there; you give a cup if they ordered a drink and they fill it at the fountain. A **tip jar** sits next to the register.

## Making a sub
- **Cold:** bread rack (grab loaf) → bread board (cut to size) → deli case (grab log) → slicer (load log, drag the carriage: one stroke = one slice; slice count depends on size; too fast tears a slice) → toppings (drag from bins; one-tap Cali Way: onion, lettuce, tomato, vinegar, oil, spices) → wrap → register / pick-up counter.
- **Hot (cheesesteaks):** grill the meat (plus onions and peppers if ordered) on a timer (burns if left) → onto cut bread → toppings like a cold sub → wrap → register / pick-up counter.
- Slicer keeps a 3-log rack so you don't fetch every log every time.

## Upkeep
- Refill the chip stand and the RTD cooler from back stock (walk out through the flap).

## Art (later, preview first)
- Character: 8-direction walk from 5 generated directions (S, SE, E, NE, N) mirrored for the rest, about 4 frames each plus idle, from one reference sheet.
- One painted shop floor, one close-up background per station. No text in images.

## Build order
1. Grey-box prototype on a branch: walking, carrying, talk-to-order, bread, fridge → slicer drag, toppings, wrap, register, pick-up.
2. Hot station, online orders, refills.
3. Art pass.
