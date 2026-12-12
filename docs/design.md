# Lunch Rush: walkable shop design

Agreed direction (Dec 2026); layout approved at rev 13. Supersedes the tap-only 0.1.0a layout. Wireframes: [floor](mockups/floor.png) (source: [floor.html](mockups/floor.html)), [slicer screen](mockups/slicer.png). These are free grey-box wireframes; no art has been generated.

## Story
You play **Yina**, a professional restaurant gap filler. Restaurants that get slammed at lunch hire her for the rush, 11 AM to 2 PM. Each restaurant is a new gig; Cali Mike's is the first.

**Yina's look** (based on a real person, described in words only: her photo is never sent to image models or committed):
- **Purple scrubs** (her favorite color), V-neck top and pants, at every restaurant. That's her thing: she shows up in scrubs, not the house uniform. Purple is her color throughout the game.
- Dark hair with a purple tint, pulled back in a low bun with loose strands at the front.
- Round thin-rimmed glasses, a small nose stud and earrings.
- Chunky pale-pink sneakers, a black smartwatch and a red string bracelet.
- Optional props: a big black tumbler and a lanyard of keychains clipped to her pocket. A canvas tote for the title screen, with no brand logos.
- Grey-box sprite uses this palette now (`YINA` in `src/client/shop/draw.ts`). Generated art waits for an approved mockup, like all art.

## Menus
- **Title screen:** a storefront, later rotating through every restaurant's storefront as they're added (Cali Mike's now; a burrito place modelled on Chipotle is next, under our own name, once Cali Mike's is mastered). The game draws the restaurant name on the blank sign.
- **Gig app:** Yina's phone, where she picks a shift from the restaurants available (just Cali Mike's for now). Co-op ("bring a crew" / join with a code) is reserved here, marked coming later (#12).
- Mockups: free HTML wireframes; art style chosen from `art/style-tests/` (cartoon vs painted).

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
- **Breads:** White, Rosemary Parm, and Gluten-Free (individually wrapped rolls, regular only). Most customers want white.
- **Bread rack:** a real rack of pans, shuffled each shift, with no labels: you pick a loaf by its look (white: smooth pale crust with scores; rosemary parm: deeper gold with herb flecks and baked parmesan; gluten-free: short roll in a plastic sleeve). Hands just say "a loaf". Grab the wrong one and you'll make the wrong sub.
- **Bread board & slicer are one bench screen** (they sit side by side on the line):
  - The board has a big **work area** (drawn to scale: its width is one loaf) and a **leftovers** shelf below. Set the loaf down, click it to slice it open lengthwise (the crumb inside both halves shows), then drag the knife down at the Mini (a quarter loaf), Regular (half) or Giant (the whole loaf) mark.
  - The rest of the loaf goes to the leftovers shelf for the next sub; click a leftover to bring it back to the work area, or toss it. The board holds up to 12 pieces.
  - The opened sub stays in the work area while you lay slices on it.
  - Slices are the same size as the log on the carriage, whose round face sits against the blade.
  - Slicer, drawn from where you stand: paper on the left, the blade, then the carriage on its track. Rack logs from the deli case (3-log rack) and load one on the carriage. Push the carriage forward past the blade and pull it back: each full stroke drops a slice off the left of the blade onto the paper (the paper holds 8). A cutting push under 0.45 s tears the slice: faster than the ~58 strokes/min top speed of a commercial automatic slicer.
  - Drag each slice from the paper onto the bread; it stays where you drop it, so you shingle them along the bread. Positions are recorded for coverage scoring later (#11).
- **Deli goes back in the case.** One log of each meat or cheese can be out at a time (in hands, on the slicer rack or the carriage). The HUD shows how long each has been out. At 40 s you're warned; at 60 s (about 25 minutes on the shop clock) it spoils: stars lost, it can't be sliced or put back, and you have to carry it to the **trash** on the counter next to the bag counter before you can take a fresh one.
- **Trash** (next to the bag counter) takes spoiled deli, ruined subs and spare bread. Good deli can't be thrown out.
- **Cold:** bread rack → bench (cut, slice, lay on meat and cheese) → toppings (ask the customer; one-tap Cali Way: onion, lettuce, tomato, vinegar, oil, spices) → wrap → register.
- **Checking at the register:** a deal-breaker (wrong bread, wrong size, missing or extra meat or cheese) is **refused**: no sale, the sub is wasted, the customer waits for a remake and the clock keeps running. Smaller slips (skimpy slices, a missed topping or sauce) are paid for, without a tip.
- **Hot (cheesesteaks):** grill the meat (plus onions and peppers if ordered) on a timer (burns if left) → onto cut bread → toppings like a cold sub → wrap → register / pick-up counter.

## Upkeep
- Refill the chip stand and the RTD cooler from back stock (walk out through the flap).

## Art (later, preview first)
- Character: 8-direction walk from 5 generated directions (S, SE, E, NE, N) mirrored for the rest, about 4 frames each plus idle, from one reference sheet.
- One painted shop floor, one close-up background per station. No text in images.

## Build order
1. Grey-box prototype on a branch: walking, carrying, talk-to-order, bread, fridge → slicer drag, toppings, wrap, register, pick-up.
2. Hot station, online orders, refills.
3. Art pass.
