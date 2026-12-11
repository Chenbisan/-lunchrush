# Lunch Rush: walkable shop design

Agreed direction (Dec 2026); layout approved at rev 12. Supersedes the tap-only 0.1.0a layout. Wireframes: [floor](mockups/floor.png) (source: [floor.html](mockups/floor.html)), [slicer screen](mockups/slicer.png). These are free grey-box wireframes; no art has been generated.

## Platform and controls
- **Desktop browser only.** No phone layout.
- **2.5D**, 3/4 top-down, camera behind the worker; customers on the far side of the counter.
- **WASD** walks in 8 directions. **E** or a click on the station you're standing at opens its close-up screen. **Mouse** (click, drag) does the work there. **Esc** or any WASD key walks away.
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
- **Walk-in:** a customer waits at the deli case. You walk there and talk to them (E) to take the order; the ticket joins the queue at the top of the screen.
- **Online:** arrive at a rate set by the level, tagged ONLINE in the queue, each with a promised pick-up time. Make it, wrap it and bag it at the bag counter, where finished online orders are held. Online customers queue at the pick-up counter; you fetch their bag from the bag counter and hand it over. Have it bagged by the pick-up time. Turnaround times to be tuned.
- **Hand-off:** walk-in customers pay at the register (you ring them up and give a cup if they ordered a drink), then pick up their own sub at the pick-up counter and fill their own drink at the fountain.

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
