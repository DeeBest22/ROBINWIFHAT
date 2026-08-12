# Subway Dash Runner

Create a high-quality 3D endless runner game inspired by Subway Surfers, focusing heavily on making the core gameplay extremely smooth, responsive, polished, and fun.

I will provide images of the main character and obstacles. Use the images I provide as the visual source of truth for the corresponding game assets. Do not replace them with unrelated characters or obstacles.

The goal is NOT to build a game with lots of menus or unnecessary features. Focus almost entirely on making the actual running gameplay feel excellent.

1. CORE GAMEPLAY

The player controls the supplied character who continuously runs forward through an endless subway/railway environment.

The game should have a three-lane system:

Left lane

Middle lane

Right lane

The player can smoothly move between the three lanes.

The character must never feel like they are teleporting between lanes. Lane changes should have a short, smooth animation with natural movement.

The game should feel fast and responsive from the first second.

2. CONTROLS

Mobile

Swipe left → move one lane left

Swipe right → move one lane right

Swipe up → jump

Swipe down → slide

Keyboard

A / Left Arrow → move left

D / Right Arrow → move right

W / Up Arrow / Space → jump

S / Down Arrow → slide

Controls must respond immediately.

Do not add unnecessary delays between the player's swipe/key press and the character's movement.

3. PLAYER

Use my supplied character image as the main character.

Keep the character visually consistent with the supplied image.

The character should have smooth animations for:

Running

Jumping

Falling

Landing

Sliding

Lane switching

The running animation should continuously play while the character is moving.

The character should remain clearly visible from the third-person camera.

4. CAMERA

Use a polished third-person camera positioned behind the character.

The camera should:

Follow the player smoothly

Stay slightly above and behind the character

Keep the character centered

Show enough of the track ahead to allow the player to react to obstacles

Smoothly follow jumps

Avoid sudden movements

Add very subtle camera movement to make the game feel alive.

Do NOT make the camera shaky or disorienting.

5. ENDLESS TRACK

Create an infinite procedural subway/railway track.

The player should continuously move forward while new sections of the environment are generated ahead.

Old sections behind the player should be removed or recycled for performance.

The track should contain three clearly defined running lanes.

Create an attractive subway environment containing things such as:

Railway tracks

Subway tunnels

Platforms

Trains

Railway lights

Walls

Signs

Pillars

Underground structures

Urban scenery

The environment should look polished but should not distract from gameplay.

Avoid excessive visual clutter.

6. OBSTACLES

Use the obstacle images I provide.

Create obstacles that require the player to make quick decisions.

There should be three main types:

Jump obstacles

Low obstacles that require the player to jump over them.

Slide obstacles

Overhead obstacles that require the player to slide underneath them.

Lane obstacles

Obstacles that block one or more lanes and require the player to switch lanes.

Make the obstacles visually obvious.

The player should be able to understand what they need to do within a fraction of a second.

7. TRAINS

Add subway trains as major obstacles.

Some trains can be stationary.

Some trains should move.

Trains can occupy one or multiple lanes.

The player must be able to:

Change lanes to avoid them

Jump where appropriate

React to approaching trains

Moving trains should have believable movement and should not suddenly appear directly in front of the player without enough reaction time.

8. OBSTACLE GENERATION

This is extremely important.

Generate obstacles procedurally as the player progresses.

Create different patterns such as:

One lane blocked

Two lanes blocked

Jump obstacle

Slide obstacle

Train in one lane

Train + obstacle combination

Alternating lane obstacles

Jump followed by lane change

Slide followed by lane change

However, NEVER generate an impossible obstacle combination.

There must always be at least one physically possible way for the player to survive.

Give the player enough reaction time to understand and respond to upcoming obstacles.

9. JUMPING

Jumping should feel natural and satisfying.

The player should:

Accelerate upward smoothly

Reach a clear peak

Fall naturally

Land smoothly

Allow the player to jump over appropriate obstacles and trains.

Do not make the jump too floaty.

Do not make the jump too short.

Tune the jump height and duration specifically around the obstacle dimensions.

10. SLIDING

Sliding should feel fast and responsive.

When the player swipes down:

Character immediately transitions into a slide

Character becomes lower

Sliding collision area becomes smaller

Character travels forward while sliding

Character returns smoothly to running after the slide

The player should be able to slide underneath overhead obstacles without unfair collisions.

11. COLLISION DETECTION

Collision detection must be accurate.

Do not use huge invisible collision boxes.

The player should only collide when the character actually contacts an obstacle.

Make collision detection appropriate for:

Running

Jumping

Sliding

Lane changes

A player who barely avoids an obstacle should survive.

This is extremely important for making the game feel fair.

12. SPEED AND DIFFICULTY

Start the game at a comfortable speed.

As the player survives longer:

Gradually increase running speed

Gradually increase obstacle frequency

Introduce more difficult patterns

Introduce moving trains

Increase reaction requirements

The difficulty should increase smoothly.

Do not suddenly make the game impossible.

The player should constantly feel:

"I can do better next time."

13. GAME OVER

When the player hits an obstacle:

Stop the run

Play a short collision animation

Add a small impact effect

Show the Game Over screen

Display only the essentials:

GAME OVER

Score

Coins collected, if coins are implemented

RESTART

HOME

The Restart button should immediately start a new run.

14. SIMPLE SCORING

Keep the scoring system simple.

Score should increase automatically based primarily on distance traveled.

Display the score during gameplay.

Save the player's best score locally.

That's enough.

Do not add complicated missions, achievements, online leaderboards, shops, character upgrades, or unnecessary systems.

15. COINS

Add simple collectible coins along the track.

Place coins in interesting patterns that encourage movement.

For example:

Straight lines

Curves

Different lanes

Jump paths

When collected:

Increase the coin counter

Play a short collection sound

Add a small visual effect

Keep this simple.

16. GAME SPEED FEEL

The game should feel fast.

Use subtle effects such as:

Motion effects at high speed

Slight camera movement

Environmental motion

Passing lights

Train movement

Small particles

However, do not overdo visual effects.

The player must always be able to clearly see upcoming obstacles.

17. VISUAL QUALITY

Make the game visually polished.

Use:

Good lighting

Shadows

Reflections where appropriate

Clean textures

Good environmental depth

Atmospheric subway lighting

Smooth animations

Do not use excessive gradients, excessive particles, or unnecessary visual effects.

The gameplay should remain the visual priority.

18. PERFORMANCE

Optimize the game carefully.

Use object pooling and reusable track sections where possible.

Do not continuously create thousands of objects.

Recycle:

Track sections

Obstacles

Trains

Coins

Environmental objects

The game should remain smooth during long runs.

Target a consistently high frame rate on mobile devices.

19. MOST IMPORTANT: GAME FEEL

Spend most of the development effort on these things:

1. Responsive controls

2. Smooth lane switching

3. Good jumping

4. Good sliding

5. Very good Obstacle Placements and stuff. Well designed obstacles

6. Accurate collision detection

7. Smooth camera

8. Increasing speed

9. Interesting obstacle patterns

10. Smooth character animation

These are much more important than adding extra features.

I would rather have a game with 10 excellent features than a game with 50 mediocre features.

20. PROVIDED IMAGES

I am providing images of the character and obstacles.

Use those images in the game.

Study each image carefully before implementing the corresponding asset.

Do not randomly replace my character or obstacles.

If an image is a 2D reference, create an appropriate 3D/game representation that closely matches it.

Maintain the same visual identity throughout the game.

FINAL REQUIREMENT

Build the actual playable game, not a mockup.

The final game should immediately allow the player to:

Start → Run → Change lanes → Jump → Slide → Avoid obstacles → Avoid trains → Collect coins → Run faster → Eventually crash → Restart.

The experience should feel like a polished Subway Surfers-style endless runner, but with my supplied character and obstacle designs.

Do not spend development time on unnecessary features.

Make the core gameplay exceptionally good.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/493aed06-b538-41d8-b6e1-0f81d5bfe135).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
