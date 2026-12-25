// Spoken lines, keyed by the voice-file name from story/voice-lines.md (same key the cutscene.json "voice" field uses).
// No audio is recorded yet, so every line shows as a subtitle only.
// When a recording arrives: put the file at the "file" path (relative to index.html) and set audio: true.
export const LINES = {
  shelly_m4_coos_reveal: { speaker: 'SHELLY', text: "How did Coos get in here?", file: 'audio/voice/level-2/shelly_m4_coos_reveal.mp3', audio: 'auto' },
  shelly_m4_paul_call: { speaker: 'SHELLY', text: "Paul?! You home, Paul?!", file: 'audio/voice/level-2/shelly_m4_paul_call.mp3', audio: 'auto' },
  shelly_m4_need_shower: { speaker: 'SHELLY', text: "Being at Bill's cabin that long, I could really use a shower.", file: 'audio/voice/level-2/shelly_m4_need_shower.mp3', audio: 'auto' },
  // ---- Level 2 (story/voice-lines.md) ----
  shelly_m3_cabin_smell: { speaker: "SHELLY", text: "Guess this cabin's gonna smell like me now, isn't it, motherfucker?", file: 'audio/voice/level-2/shelly_m3_cabin_smell.mp3', audio: 'auto' },
  moose_m3_intro: { speaker: "MOOSE", text: "Load me... or get loaded.", file: 'audio/voice/level-2/moose_m3_intro.mp3', audio: 'auto' },
  shelly_cp_threaten: { speaker: "SHELLY", text: "Don't threaten me with a good time.", file: 'audio/voice/shelly/shelly_cp_threaten.mp3', audio: 'auto' },
  moose_m3_fill_me: { speaker: "MOOSE", text: "Fill me!", file: 'audio/voice/level-2/moose_m3_fill_me.mp3', audio: 'auto' },
  moose_m3_time_to_fill: { speaker: "MOOSE", text: "It's time to fill the dishwasher!", file: 'audio/voice/level-2/moose_m3_time_to_fill.mp3', audio: 'auto' },
  moose_m3_drunk_already: { speaker: "MOOSE", text: "They're drunk already.", file: 'audio/voice/level-2/moose_m3_drunk_already.mp3', audio: 'auto' },
  fourhands_m3_flashlight_brag_01: { speaker: "FOUR HANDS", text: "Twelve hundred lumens. Strobe mode. Tactical. That's my flashlight.", file: 'audio/voice/level-2/fourhands_m3_flashlight_brag_01.mp3', audio: 'auto' },
  alicia_m3_nobody_wants_it: { speaker: "ALICIA", text: "Brandon, nobody wants your flashlight.", file: 'audio/voice/level-2/alicia_m3_nobody_wants_it.mp3', audio: 'auto' },
  fourhands_m3_flashlight_brag_02: { speaker: "FOUR HANDS", text: "Good. 'Cause nobody's touching it. Not on my watch!", file: 'audio/voice/level-2/fourhands_m3_flashlight_brag_02.mp3', audio: 'auto' },
  shelly_m3_need_flashlight: { speaker: "SHELLY", text: "If I'm making it to the Taj Ma'Paul, I need that flashlight. It's my day.", file: 'audio/voice/level-2/shelly_m3_need_flashlight.mp3', audio: 'auto' },
  shelly_m3_peptides: { speaker: "SHELLY", text: "Alicia. Wow. Those peptides are really doing wonders for you.", file: 'audio/voice/level-2/shelly_m3_peptides.mp3', audio: 'auto' },
  alicia_m3_thank_you: { speaker: "ALICIA", text: "Thank you, Shelly. Finally, someone notices.", file: 'audio/voice/level-2/alicia_m3_thank_you.mp3', audio: 'auto' },
  fourhands_m3_peptides_explained: { speaker: "FOUR HANDS", text: "Peptides are short chains of amino acids. Your body makes 'em. There's peptides in a chicken breast. Masters degree!", file: 'audio/voice/level-2/fourhands_m3_peptides_explained.mp3', audio: 'auto' },
  alicia_m3_loses_it: { speaker: "ALICIA", text: "A CHICKEN BREAST?! Fourteen years, Brandon! Fourteen years and you compare my business to a CHICKEN BREAST?!", file: 'audio/voice/level-2/alicia_m3_loses_it.mp3', audio: 'auto' },
  fourhands_m3_dont_do_that: { speaker: "FOUR HANDS", text: "Don't do that. Don't do the thing.", file: 'audio/voice/level-2/fourhands_m3_dont_do_that.mp3', audio: 'auto' },
  fourhands_m3_argue_01: { speaker: "FOUR HANDS", text: "You're not gonna bang me for a chicken breast. I get it.", file: 'audio/voice/level-2/fourhands_m3_argue_01.mp3', audio: 'auto' },
  alicia_m3_argue_01: { speaker: "ALICIA", text: "I'm not gonna bang you for ANYTHING, Brandon.", file: 'audio/voice/level-2/alicia_m3_argue_01.mp3', audio: 'auto' },
  fourhands_m3_argue_02: { speaker: "FOUR HANDS", text: "Meet me in the bathroom. We'll talk about it like adults.", file: 'audio/voice/level-2/fourhands_m3_argue_02.mp3', audio: 'auto' },
  alicia_m3_argue_02: { speaker: "ALICIA", text: "I am not meeting you in the bathroom!", file: 'audio/voice/level-2/alicia_m3_argue_02.mp3', audio: 'auto' },
  fourhands_m3_argue_03: { speaker: "FOUR HANDS", text: "Masters degree, Alicia!", file: 'audio/voice/level-2/fourhands_m3_argue_03.mp3', audio: 'auto' },
  alicia_m3_argue_03: { speaker: "ALICIA", text: "Your masters degree came in the mail!", file: 'audio/voice/level-2/alicia_m3_argue_03.mp3', audio: 'auto' },
  fourhands_m4_chase_01: { speaker: "FOUR HANDS", text: "THAT'S MY FLASHLIGHT!", file: 'audio/voice/level-2/fourhands_m4_chase_01.mp3', audio: 'auto' },
  fourhands_m4_chase_02: { speaker: "FOUR HANDS", text: "Not on my watch! NOT ON MY WATCH!", file: 'audio/voice/level-2/fourhands_m4_chase_02.mp3', audio: 'auto' },
  fourhands_m4_chase_03: { speaker: "FOUR HANDS", text: "Shelly, you shit bag! Get back here, you shit bag!", file: 'audio/voice/level-2/fourhands_m4_chase_03.mp3', audio: 'auto' },
  fourhands_m4_chase_04: { speaker: "FOUR HANDS", text: "Don't do that! Don't you run from me!", file: 'audio/voice/level-2/fourhands_m4_chase_04.mp3', audio: 'auto' },
  fourhands_m4_chase_05: { speaker: "FOUR HANDS", text: "You're not gonna bang me for a flashlight! Not this time!", file: 'audio/voice/level-2/fourhands_m4_chase_05.mp3', audio: 'auto' },
  fourhands_m4_chase_sales: { speaker: 'FOUR HANDS', text: "I lead a team of highly competitive sales people! You think that's gonna stop me?!", file: 'audio/voice/level-2/fourhands_m4_chase_sales.mp3', audio: 'auto' },
  shelly_m4_chase_consequence: { speaker: 'SHELLY', text: "Jesus, all these branches — there'd be a real CONSEQUENCE if I drove my Tesla through here.", file: 'audio/voice/level-2/shelly_m4_chase_consequence.mp3', audio: 'auto' },
  fourhands_m4_chase_cockzilla: { speaker: 'FOUR HANDS', text: "Cockzilla's coming for you, Shelly!", file: 'audio/voice/level-2/fourhands_m4_chase_cockzilla.mp3', audio: 'auto' },
  fourhands_m4_chase_jigs: { speaker: 'FOUR HANDS', text: 'NOT MY JIGS! THOSE ARE MY GOOD JIGS!', file: 'audio/voice/level-2/fourhands_m4_chase_jigs.mp3', audio: 'auto' },
  fourhands_m4_chase_pretty: { speaker: 'FOUR HANDS', text: '...Am I pretty?', file: 'audio/voice/level-2/fourhands_m4_chase_pretty.mp3', audio: 'auto' },
  fourhands_m4_chase_caught: { speaker: 'FOUR HANDS', text: 'Cockzilla gotcha, shit bag!', file: 'audio/voice/level-2/fourhands_m4_chase_caught.mp3', audio: 'auto' },
  fourhands_m4_out_of_breath: { speaker: "FOUR HANDS", text: "That's... my... flashlight... ...masters degree.", file: 'audio/voice/level-2/fourhands_m4_out_of_breath.mp3', audio: 'auto' },
  // Bonus recorded lines (GGC-97): Four Hands revisit at his cabin in free roam, and friendly George after the fight
  fourhands_m4_revisit_01: { speaker: 'FOUR HANDS', text: 'She left. Took the peptides. Left the chair.', file: 'audio/voice/level-2/fourhands_m4_revisit_01.mp3', audio: 'auto' },
  fourhands_m4_revisit_02: { speaker: 'FOUR HANDS', text: "You know you're the reason I can't get laid, right, Shelly? Deal Breaker.", file: 'audio/voice/level-2/fourhands_m4_revisit_02.mp3', audio: 'auto' },
  fourhands_m4_revisit_03: { speaker: 'FOUR HANDS', text: "I'm not mad. I'm disappointed. Shit bag.", file: 'audio/voice/level-2/fourhands_m4_revisit_03.mp3', audio: 'auto' },
  fourhands_m4_revisit_04: { speaker: 'FOUR HANDS', text: 'Meet me in the bathroom. ...Not like that. I just want my flashlight back.', file: 'audio/voice/level-2/fourhands_m4_revisit_04.mp3', audio: 'auto' },
  fourhands_m4_revisit_05: { speaker: 'FOUR HANDS', text: "Masters degree. And I'm sitting out here in the dark.", file: 'audio/voice/level-2/fourhands_m4_revisit_05.mp3', audio: 'auto' },
  george_m4_after_01: { speaker: 'GEORGE', text: 'Shotgun. Stairs. Again. ...Real wake-up call.', file: 'audio/voice/level-2/george_m4_after_01.mp3', audio: 'auto' },
  george_m4_after_02: { speaker: 'GEORGE', text: "Don't tell the hermit.", file: 'audio/voice/level-2/george_m4_after_02.mp3', audio: 'auto' },
  shelly_m3_tree_exit: { speaker: 'SHELLY', text: "...Maine. Right where I left it.", file: 'audio/voice/level-2/shelly_m3_tree_exit.mp3', audio: 'auto' },
  shelly_m3_ditch_gear: { speaker: 'SHELLY', text: "I'm not walking through Maine in flippers.", file: 'audio/voice/level-2/shelly_m3_ditch_gear.mp3', audio: 'auto' },
  shelly_m4_one_moon: { speaker: 'SHELLY', text: "George, there's one moon. And nobody's coming off it to fuck you.", file: 'audio/voice/level-2/shelly_m4_one_moon.mp3', audio: 'auto' },
  shelly_m4_recap_10b: { speaker: 'SHELLY', text: "Then he shot it off again.", file: 'audio/voice/level-2/shelly_m4_recap_10b.mp3', audio: 'auto' },
  shelly_m4_its_locked: { speaker: 'SHELLY', text: "It's locked!", file: 'audio/voice/level-2/shelly_m4_its_locked.mp3', audio: 'auto' },
  shelly_m4_mary_hint: { speaker: 'SHELLY', text: "Mary doesn't take orders — I have to pay attention to what she wants to make and choose that.", file: 'audio/voice/level-2/shelly_m4_mary_hint.mp3', audio: 'auto' },
  shelly_m4_locked_door: { speaker: 'SHELLY', text: "I'll have to try Bill's shit hole. He probably has a spare key.", file: 'audio/voice/level-2/shelly_m4_locked_door.mp3', audio: 'auto' },
  shelly_m4_wheels_on_bus: { speaker: 'SHELLY', text: "...Is that 'The Wheels on the Bus'?", file: 'audio/voice/level-2/shelly_m4_wheels_on_bus.mp3', audio: 'auto' },
  shelly_m4_bus_dive: { speaker: 'SHELLY', text: "How is he driving with just a passport!!??", file: 'audio/voice/level-2/shelly_m4_bus_dive.mp3', audio: 'auto' },
  shelly_m4_take_key: { speaker: 'SHELLY', text: "Tucky boy.", file: 'audio/voice/level-2/shelly_m4_take_key.mp3', audio: 'auto' },
  shelly_m4_remington_steele: { speaker: 'SHELLY', text: "I think you forgot Remington Steele over here.", file: 'audio/voice/level-2/shelly_m4_remington_steele.mp3', audio: 'auto' },
  elmo_m4_intro_01: { speaker: 'ELMO', text: "Elmo say no no no! Nobody rides Elmo's bus without a ticket!", file: 'audio/voice/level-2/elmo_m4_intro_01.mp3', audio: 'auto' },
  shelly_m4_elmo_license: { speaker: 'SHELLY', text: "Do you even have a license?", file: 'audio/voice/level-2/shelly_m4_elmo_license.mp3', audio: 'auto' },
  elmo_m4_license: { speaker: 'ELMO', text: "They told me it was eighty bucks to renew my license. I was like, FUCK THAT!", file: 'audio/voice/level-2/elmo_m4_license.mp3', audio: 'auto' },
  elmo_m4_taunt_01: { speaker: 'ELMO', text: "Elmo say no no no!", file: 'audio/voice/level-2/elmo_m4_taunt_01.mp3', audio: 'auto' },
  elmo_m4_taunt_02: { speaker: 'ELMO', text: "Elmo got a whole case! Elmo got TWO whole cases!", file: 'audio/voice/level-2/elmo_m4_taunt_02.mp3', audio: 'auto' },
  elmo_m4_taunt_03: { speaker: 'ELMO', text: "Eighty bucks! For a piece of plastic!", file: 'audio/voice/level-2/elmo_m4_taunt_03.mp3', audio: 'auto' },
  elmo_m4_taunt_04: { speaker: 'ELMO', text: "Last stop! Everybody off! Especially you!", file: 'audio/voice/level-2/elmo_m4_taunt_04.mp3', audio: 'auto' },
  elmo_m4_taunt_05: { speaker: 'ELMO', text: "Elmo meant to do that.", file: 'audio/voice/level-2/elmo_m4_taunt_05.mp3', audio: 'auto' },
  elmo_m4_beef_transform: { speaker: 'ELMO', text: "Elmo feel... eighty percent lean.", file: 'audio/voice/level-2/elmo_m4_beef_transform.mp3', audio: 'auto' },
  shelly_m4_beef_reaction: { speaker: 'SHELLY', text: "...Twenty percent of that is fat, Mo Mo.", file: 'audio/voice/level-2/shelly_m4_beef_reaction.mp3', audio: 'auto' },
  george_m4_hold_my_beer: { speaker: 'GEORGE', text: "Hold my beer\u2014", file: 'audio/voice/level-2/george_m4_hold_my_beer.mp3', audio: 'auto' },
  elmo_m4_ice_cream: { speaker: 'ELMO', text: "...Elmo say yes yes yes.", file: 'audio/voice/level-2/elmo_m4_ice_cream.mp3', audio: 'auto' },
  elmo_m4_passes_out: { speaker: 'ELMO', text: "(snores)", file: 'audio/voice/level-2/elmo_m4_passes_out.mp3', audio: 'auto' },
  mary_m4_window_open: { speaker: 'MARY', text: "What.", file: 'audio/voice/level-2/mary_m4_window_open.mp3', audio: 'auto' },
  shelly_m4_mary_barbie: { speaker: 'SHELLY', text: "Hey, Mary. You wanna see the Barbie movie?", file: 'audio/voice/level-2/shelly_m4_mary_barbie.mp3', audio: 'auto' },
  mary_m4_barbie_01: { speaker: 'MARY', text: "Fuck off. Are you retarded?", file: 'audio/voice/level-2/mary_m4_barbie_01.mp3', audio: 'auto' },
  mary_m4_barbie_02: { speaker: 'MARY', text: "I never even played with Barbies. I only ever used them when my Ninja Turtles needed bitches.", file: 'audio/voice/level-2/mary_m4_barbie_02.mp3', audio: 'auto' },
  mary_m4_start: { speaker: 'MARY', text: "You ordering or what? Clock's running.", file: 'audio/voice/level-2/mary_m4_start.mp3', audio: 'auto' },
  mary_m4_insult_01: { speaker: 'MARY', text: "Hurry up. I got four dogs and none of 'em are this slow.", file: 'audio/voice/level-2/mary_m4_insult_01.mp3', audio: 'auto' },
  mary_m4_insult_02: { speaker: 'MARY', text: "Tick tock, Costco.", file: 'audio/voice/level-2/mary_m4_insult_02.mp3', audio: 'auto' },
  mary_m4_insult_03: { speaker: 'MARY', text: "It's a menu. It has words. You can read, right?", file: 'audio/voice/level-2/mary_m4_insult_03.mp3', audio: 'auto' },
  mary_m4_insult_04: { speaker: 'MARY', text: "You order like you've got a coupon.", file: 'audio/voice/level-2/mary_m4_insult_04.mp3', audio: 'auto' },
  mary_m4_insult_05: { speaker: 'MARY', text: "That's not on the menu. Nothing you want is on the menu.", file: 'audio/voice/level-2/mary_m4_insult_05.mp3', audio: 'auto' },
  mary_m4_fail: { speaker: 'MARY', text: "Next.", file: 'audio/voice/level-2/mary_m4_fail.mp3', audio: 'auto' },
  mary_m4_win: { speaker: 'MARY', text: "...Fine. Take the pad. Don't come back.", file: 'audio/voice/level-2/mary_m4_win.mp3', audio: 'auto' },
  jim_m4_intro: { speaker: 'JIM', text: "Can you read? I made that sign. It's laminated.", file: 'audio/voice/level-2/jim_m4_intro.mp3', audio: 'auto' },
  shelly_m4_jim_log_01: { speaker: 'SHELLY', text: "FUCK YOU, JIM!", file: 'audio/voice/level-2/shelly_m4_jim_log_01.mp3', audio: 'auto' },
  shelly_m4_jim_log_02: { speaker: 'SHELLY', text: "JIM'S A QUEER!", file: 'audio/voice/level-2/shelly_m4_jim_log_02.mp3', audio: 'auto' },
  jim_m4_rage_01: { speaker: 'JIM', text: "That's a maple. I planted that maple.", file: 'audio/voice/level-2/jim_m4_rage_01.mp3', audio: 'auto' },
  jim_m4_rage_02: { speaker: 'JIM', text: "It's been years! YEARS! Let it go!", file: 'audio/voice/level-2/jim_m4_rage_02.mp3', audio: 'auto' },
  jim_m4_rage_03: { speaker: 'JIM', text: "That fire is not up to code! There IS no code! I'll write one!", file: 'audio/voice/level-2/jim_m4_rage_03.mp3', audio: 'auto' },
  jim_m4_rage_04: { speaker: 'JIM', text: "I built half of Paul's house! The good half!", file: 'audio/voice/level-2/jim_m4_rage_04.mp3', audio: 'auto' },
  jim_m4_rage_05: { speaker: 'JIM', text: "One point twenty-one GIGAWATTS!", file: 'audio/voice/level-2/jim_m4_rage_05.mp3', audio: 'auto' },
  shelly_m4_jim_gigawatts: { speaker: 'SHELLY', text: "...Jim, nobody knows what that means.", file: 'audio/voice/level-2/shelly_m4_jim_gigawatts.mp3', audio: 'auto' },
  jim_m4_chop_tree: { speaker: 'JIM', text: "THAT WAS LOAD-BEARING!", file: 'audio/voice/level-2/jim_m4_chop_tree.mp3', audio: 'auto' },
  jim_m4_fire_out: { speaker: 'JIM', text: "Hook up a hose.", file: 'audio/voice/level-2/jim_m4_fire_out.mp3', audio: 'auto' },
  jim_m4_porch_catches: { speaker: 'JIM', text: "No. No no no. That's cedar. That's PRESSURE-TREATED cedar!", file: 'audio/voice/level-2/jim_m4_porch_catches.mp3', audio: 'auto' },
  shelly_m4_jim_porch: { speaker: 'SHELLY', text: "Should've hooked up a hose, Jim.", file: 'audio/voice/level-2/shelly_m4_jim_porch.mp3', audio: 'auto' },
  jim_m4_house_burns: { speaker: 'JIM', text: "I did the electrical myself!", file: 'audio/voice/level-2/jim_m4_house_burns.mp3', audio: 'auto' },
  shelly_m4_jim_electrical: { speaker: 'SHELLY', text: "Yeah. We can tell.", file: 'audio/voice/level-2/shelly_m4_jim_electrical.mp3', audio: 'auto' },
  jim_m4_ashes: { speaker: 'JIM', text: "...I'm calling the association.", file: 'audio/voice/level-2/jim_m4_ashes.mp3', audio: 'auto' },
  shelly_m4_jim_no_association: { speaker: 'SHELLY', text: "There's no association, Jim. It's the woods.", file: 'audio/voice/level-2/shelly_m4_jim_no_association.mp3', audio: 'auto' },
  jim_m4_starting_one: { speaker: 'JIM', text: "Then I'm starting one.", file: 'audio/voice/level-2/jim_m4_starting_one.mp3', audio: 'auto' },
  paul_m4_jim_silhouette: { speaker: 'PAUL', text: "Good shit.", file: 'audio/voice/level-2/paul_m4_jim_silhouette.mp3', audio: 'auto' },
  chuck_m4_greet: { speaker: 'CHUCK', text: "Bradbury Market. Open. Technically.", file: 'audio/voice/level-2/chuck_m4_greet.mp3', audio: 'auto' },
  shelly_m4_chuck_register: { speaker: 'SHELLY', text: "Chuck. You kept the register?", file: 'audio/voice/level-2/shelly_m4_chuck_register.mp3', audio: 'auto' },
  chuck_m4_register: { speaker: 'CHUCK', text: "They took the store. They took the house. They took the wife. I took the register.", file: 'audio/voice/level-2/chuck_m4_register.mp3', audio: 'auto' },
  shelly_m4_chuck_belts: { speaker: 'SHELLY', text: "Why are you wearing two belts?", file: 'audio/voice/level-2/shelly_m4_chuck_belts.mp3', audio: 'auto' },
  chuck_m4_big_johnson: { speaker: 'CHUCK', text: "Double belt for a big Johnson.", file: 'audio/voice/level-2/chuck_m4_big_johnson.mp3', audio: 'auto' },
  shelly_m4_chuck_list: { speaker: 'SHELLY', text: "...I need pickled eggs, red hot dogs, and a VHS tape.", file: 'audio/voice/level-2/shelly_m4_chuck_list.mp3', audio: 'auto' },
  chuck_m4_list: { speaker: 'CHUCK', text: "Clock's runnin'. Like my ex-wife.", file: 'audio/voice/level-2/chuck_m4_list.mp3', audio: 'auto' },
  chuck_m4_wrong_01: { speaker: 'CHUCK', text: "That's not for sale. That's my lunch.", file: 'audio/voice/level-2/chuck_m4_wrong_01.mp3', audio: 'auto' },
  chuck_m4_wrong_02: { speaker: 'CHUCK', text: "That's a tackle box. You don't want what's in there.", file: 'audio/voice/level-2/chuck_m4_wrong_02.mp3', audio: 'auto' },
  chuck_m4_wrong_03: { speaker: 'CHUCK', text: "That's evidence.", file: 'audio/voice/level-2/chuck_m4_wrong_03.mp3', audio: 'auto' },
  chuck_m4_eggs: { speaker: 'CHUCK', text: "Jar's from oh-nine. Eggs don't know what year it is.", file: 'audio/voice/level-2/chuck_m4_eggs.mp3', audio: 'auto' },
  chuck_m4_poor_cows: { speaker: 'CHUCK', text: "Oh, those poor cows.", file: 'audio/voice/level-2/chuck_m4_poor_cows.mp3', audio: 'auto' },
  shelly_m4_chuck_red: { speaker: 'SHELLY', text: "Why are they red, Chuck?", file: 'audio/voice/level-2/shelly_m4_chuck_red.mp3', audio: 'auto' },
  chuck_m4_red: { speaker: 'CHUCK', text: "Because they're the good ones.", file: 'audio/voice/level-2/chuck_m4_red.mp3', audio: 'auto' },
  chuck_m4_carpenters: { speaker: 'CHUCK', text: "That's why we don't let fuckin' females be carpenters.", file: 'audio/voice/level-2/chuck_m4_carpenters.mp3', audio: 'auto' },
  shelly_m4_chuck_you_built_it: { speaker: 'SHELLY', text: "Chuck. You built that shelf.", file: 'audio/voice/level-2/shelly_m4_chuck_you_built_it.mp3', audio: 'auto' },
  chuck_m4_learned_nothing: { speaker: 'CHUCK', text: "And I learned nothing.", file: 'audio/voice/level-2/chuck_m4_learned_nothing.mp3', audio: 'auto' },
  chuck_m4_ring_up: { speaker: 'CHUCK', text: "Eggs, red hots, one tape. Twelve dollars. Cash. The card machine went in the divorce.", file: 'audio/voice/level-2/chuck_m4_ring_up.mp3', audio: 'auto' },
  shelly_m4_chuck_haggle: { speaker: 'SHELLY', text: "You do a Costco discount?", file: 'audio/voice/level-2/shelly_m4_chuck_haggle.mp3', audio: 'auto' },
  chuck_m4_offscreen_shotgun: { speaker: 'CHUCK', text: "MORT! GET THE SHOTGUN!", file: 'audio/voice/level-2/chuck_m4_offscreen_shotgun.mp3', audio: 'auto' },
  mort_m4_offscreen_franks: { speaker: 'MORT', text: "Franks and beans!", file: 'audio/voice/level-2/mort_m4_offscreen_franks.mp3', audio: 'auto' },
  shelly_m4_chuck_pays: { speaker: 'SHELLY', text: "...Twelve's fine.", file: 'audio/voice/level-2/shelly_m4_chuck_pays.mp3', audio: 'auto' },
  chuck_m4_gives_token: { speaker: 'CHUCK', text: "TUMBLEDOWN\" tape) \"Be kind. Rewind.", file: 'audio/voice/level-2/chuck_m4_gives_token.mp3', audio: 'auto' },
  chuck_m4_fail: { speaker: 'CHUCK', text: "We're closed. Forever. Again.", file: 'audio/voice/level-2/chuck_m4_fail.mp3', audio: 'auto' },
  mort_m4_wave: { speaker: 'MORT', text: "Ricky Martin! Shake a bon bon!", file: 'audio/voice/level-2/mort_m4_wave.mp3', audio: 'auto' },
  mort_m4_franks: { speaker: 'MORT', text: "Franks and beans!", file: 'audio/voice/level-2/mort_m4_franks.mp3', audio: 'auto' },
  shelly_m4_mort_no_sink: { speaker: 'SHELLY', text: "...I didn't hear a sink, Mort.", file: 'audio/voice/level-2/shelly_m4_mort_no_sink.mp3', audio: 'auto' },
  shelly_m4_mort_beer: { speaker: 'SHELLY', text: "Mort. You want a beer?", file: 'audio/voice/level-2/shelly_m4_mort_beer.mp3', audio: 'auto' },
  mort_m4_piss: { speaker: 'MORT', text: "I drink piss.", file: 'audio/voice/level-2/mort_m4_piss.mp3', audio: 'auto' },
  shelly_m4_mort_okay: { speaker: 'SHELLY', text: "...Okay. Keep the beer. Keep the hand.", file: 'audio/voice/level-2/shelly_m4_mort_okay.mp3', audio: 'auto' },
  shelly_m4_mort_sneeze: { speaker: 'SHELLY', text: "Ah... AH... sorry. I'm contagious. Very contagious.", file: 'audio/voice/level-2/shelly_m4_mort_sneeze.mp3', audio: 'auto' },
  shelly_m4_mort_phone: { speaker: 'SHELLY', text: "Costco Optical. No, I can't hold. I'm busy not shaking a hand.", file: 'audio/voice/level-2/shelly_m4_mort_phone.mp3', audio: 'auto' },
  shelly_m4_mort_fistbump: { speaker: 'SHELLY', text: "Bump it. Bump it. That's how we do it now. Since the war.", file: 'audio/voice/level-2/shelly_m4_mort_fistbump.mp3', audio: 'auto' },
  shelly_m4_mort_boombox: { speaker: 'SHELLY', text: "I'm not here, Mort. I'm the music now.", file: 'audio/voice/level-2/shelly_m4_mort_boombox.mp3', audio: 'auto' },
  mort_m4_jets: { speaker: 'MORT', text: "The god damn jets!", file: 'audio/voice/level-2/mort_m4_jets.mp3', audio: 'auto' },
  shelly_m4_mort_jets: { speaker: 'SHELLY', text: "Not that hand! Not the sky hand!", file: 'audio/voice/level-2/shelly_m4_mort_jets.mp3', audio: 'auto' },
  shelly_m4_mort_fail: { speaker: 'SHELLY', text: "Oh no. Oh, it's warm. Why is it warm.", file: 'audio/voice/level-2/shelly_m4_mort_fail.mp3', audio: 'auto' },
  mort_m4_crying: { speaker: 'MORT', text: "I'm crying.", file: 'audio/voice/level-2/mort_m4_crying.mp3', audio: 'auto' },
  mort_m4_gives_token: { speaker: 'MORT', text: "Ricky Martin.", file: 'audio/voice/level-2/mort_m4_gives_token.mp3', audio: 'auto' },
  dom_m4_whats_this: { speaker: 'DOM', text: "You a flat lander?", file: 'audio/voice/level-2/dom_m4_whats_this.mp3', audio: 'auto' },
  shelly_m4_dom_hi: { speaker: 'SHELLY', text: "I'm from Connecti\u2014", file: 'audio/voice/level-2/shelly_m4_dom_hi.mp3', audio: 'auto' },
  dom_m4_cant_hear: { speaker: 'DOM', text: "WHAT!? I can't hear you. I'm nearly deaf!", file: 'audio/voice/level-2/dom_m4_cant_hear.mp3', audio: 'auto' },
  shelly_m4_dom_snow: { speaker: 'SHELLY', text: "Why is there snow in your driveway? It's not snowing anywhere.", file: 'audio/voice/level-2/shelly_m4_dom_snow.mp3', audio: 'auto' },
  dom_m4_road_open: { speaker: 'DOM', text: "They only keep this road open because I asked them to.", file: 'audio/voice/level-2/dom_m4_road_open.mp3', audio: 'auto' },
  tourist_m4_explain_01: { speaker: 'FLAT LANDER', text: "Sir, the GPS said this was a road\u2014", file: 'audio/voice/level-2/tourist_m4_explain_01.mp3', audio: 'auto' },
  tourist_m4_explain_02: { speaker: 'FLAT LANDER', text: "We're actually from New Jers\u2014", file: 'audio/voice/level-2/tourist_m4_explain_02.mp3', audio: 'auto' },
  tourist_m4_explain_03: { speaker: 'FLAT LANDER', text: "Is there a Dunkin' near\u2014", file: 'audio/voice/level-2/tourist_m4_explain_03.mp3', audio: 'auto' },
  dom_m4_bingo: { speaker: 'DOM', text: "I'm gonna be late for fuckin' bingo!", file: 'audio/voice/level-2/dom_m4_bingo.mp3', audio: 'auto' },
  dom_m4_hook_it: { speaker: 'DOM', text: "Grab the hook. Not the hood. The HOOK.", file: 'audio/voice/level-2/dom_m4_hook_it.mp3', audio: 'auto' },
  shelly_m4_dom_hooked: { speaker: 'SHELLY', text: "It's hooked!", file: 'audio/voice/level-2/shelly_m4_dom_hooked.mp3', audio: 'auto' },
  shelly_m4_dom_yell: { speaker: 'SHELLY', text: "IT'S! HOOKED!", file: 'audio/voice/level-2/shelly_m4_dom_yell.mp3', audio: 'auto' },
  dom_m4_too_hard: { speaker: 'DOM', text: "Easy! That's a cable, not your ex-wife.", file: 'audio/voice/level-2/dom_m4_too_hard.mp3', audio: 'auto' },
  dom_m4_too_slow: { speaker: 'DOM', text: "Bingo starts at seven. It's a quarter of.", file: 'audio/voice/level-2/dom_m4_too_slow.mp3', audio: 'auto' },
  dom_m4_five_hundred: { speaker: 'DOM', text: "This tow should cost you FIVE HUNDRED DOLLARS!", file: 'audio/voice/level-2/dom_m4_five_hundred.mp3', audio: 'auto' },
  tourist_m4_pays: { speaker: 'FLAT LANDER', text: "...Do you take Venmo?", file: 'audio/voice/level-2/tourist_m4_pays.mp3', audio: 'auto' },
  dom_m4_gives_token: { speaker: 'DOM', text: "Lucky dauber. I've got three more.", file: 'audio/voice/level-2/dom_m4_gives_token.mp3', audio: 'auto' },
  dom_m4_fail: { speaker: 'DOM', text: "That's it. I'm late for fuckin' bingo.", file: 'audio/voice/level-2/dom_m4_fail.mp3', audio: 'auto' },
  elmo_m4_asleep: { speaker: 'ELMO', text: "...eighty bucks...", file: 'audio/voice/level-2/elmo_m4_asleep.mp3', audio: 'auto' },
  shelly_cp_smell_this: { speaker: 'SHELLY', text: "Smell this.", file: 'audio/voice/shelly/shelly_cp_smell_this.mp3', audio: 'auto' },
  shelly_m4_supercharger: { speaker: 'SHELLY', text: "A Supercharger. In Bill's basement. ...Bill, you beautiful son of a bitch.", file: 'audio/voice/level-2/shelly_m4_supercharger.mp3', audio: 'auto' },
  shelly_m4_shower: { speaker: 'SHELLY', text: "Oh, that's the good pressure. That's rich-guy pressure.", file: 'audio/voice/level-2/shelly_m4_shower.mp3', audio: 'auto' },

  shelly_cp_my_day: { speaker: 'SHELLY', text: "It's my day.", file: 'audio/voice/shelly/shelly_cp_my_day.mp3', audio: 'auto' },
  shelly_cp_this_and_this: { speaker: 'SHELLY', text: 'This and this.', file: 'audio/voice/shelly/shelly_cp_this_and_this.mp3', audio: 'auto' },
  shelly_cp_this_and_this_02: { speaker: 'SHELLY', text: 'This and this.', file: 'audio/voice/shelly/shelly_cp_this_and_this_02.mp3', audio: 'auto' },
  shelly_cp_gas: { speaker: 'SHELLY', text: "If gas is killing you, you're doing something wrong.", file: 'audio/voice/shelly/shelly_cp_gas.mp3', audio: 'auto' },
  shelly_cp_comfortable: { speaker: 'SHELLY', text: "If you're comfortable, you're worthless.", file: 'audio/voice/shelly/shelly_cp_comfortable.mp3', audio: 'auto' },
  shelly_cp_backpack: { speaker: 'SHELLY', text: 'Backpack! Backpack!', file: 'audio/voice/shelly/shelly_cp_backpack.mp3', audio: 'auto' },
  shelly_m1_walking_home: { speaker: 'SHELLY', text: "Super manifold my balls! Guess I'm walking home.", file: 'audio/voice/level-1/shelly_m1_walking_home.mp3', audio: 'auto' },
  shelly_cp_fuckening: { speaker: 'SHELLY', text: 'Oh the fuckening!! So deep !!', file: 'audio/voice/shelly/shelly_cp_fuckening.mp3', audio: 'auto' },
  shelly_m1_what_was_that: { speaker: 'SHELLY', text: 'What the fuck was that?', file: 'audio/voice/level-1/shelly_m1_what_was_that.mp3', audio: 'auto' },
  // Part B: no-gear dive gag
  gavin_m2_nogear_01: { speaker: 'GAVIN', text: "Chat. My dad's drowning. Hold on, the lighting's good.", file: 'audio/voice/level-1/gavin_m2_nogear_01.mp3', audio: 'auto' },
  gavin_m2_nogear_02: { speaker: 'GAVIN', text: "Caption: optometrist can't see the bottom.", file: 'audio/voice/level-1/gavin_m2_nogear_02.mp3', audio: 'auto' },
  gavin_m2_nogear_03: { speaker: 'GAVIN', text: "Again? Chat's getting bored, Dad.", file: 'audio/voice/level-1/gavin_m2_nogear_03.mp3', audio: 'auto' },
  shelly_m2_nogear_tank: { speaker: 'SHELLY', text: "...I need a tank. Clubhouse has tanks. Delete that, Gavin.", file: 'audio/voice/level-1/shelly_m2_nogear_tank.mp3', audio: 'auto' },
  gavin_m2_nogear_posted: { speaker: 'GAVIN', text: 'Already posted.', file: 'audio/voice/level-1/gavin_m2_nogear_posted.mp3', audio: 'auto' },
  // Part B: egg roll scene (cutscene hook only; subtitles if no player)
  frank_m2_getting_hungry: { speaker: 'FRANK', text: 'Mmmm. Michael. Getting hungry!', file: 'audio/voice/level-1/frank_m2_getting_hungry.mp3', audio: 'auto' },
  shelly_m2_youre_eating: { speaker: 'SHELLY', text: "You're literally eating right now.", file: 'audio/voice/level-1/shelly_m2_youre_eating.mp3', audio: 'auto' },
  // Part B: squid Christine boss fight
  christine_m2_boss_01: { speaker: 'CHRISTINE', text: "Michael, you're forty-five. Your father had a Lexus at your age. And a mistress. Both paid off.", file: 'audio/voice/level-1/christine_m2_boss_01.mp3', audio: 'auto' },
  christine_m2_boss_02: { speaker: 'CHRISTINE', text: 'Look at you in that scuba gear. Like a sausage somebody gave up on.', file: 'audio/voice/level-1/christine_m2_boss_02.mp3', audio: 'auto' },
  christine_m2_boss_03: { speaker: 'CHRISTINE', text: 'I told the girls at bridge you died. It was easier.', file: 'audio/voice/level-1/christine_m2_boss_03.mp3', audio: 'auto' },
  christine_m2_boss_04: { speaker: 'CHRISTINE', text: 'Did you see that private jet went down? Rich people falling out of the sky. I slept like a baby.', file: 'audio/voice/level-1/christine_m2_boss_04.mp3', audio: 'auto' },
  christine_m2_boss_05: { speaker: 'CHRISTINE', text: "Costco optometrist. I tell people you're a doctor. Then I laugh.", file: 'audio/voice/level-1/christine_m2_boss_05.mp3', audio: 'auto' },
  christine_m2_boss_06: { speaker: 'CHRISTINE', text: "Gavin's going to turn out just like you. I've started praying against it.", file: 'audio/voice/level-1/christine_m2_boss_06.mp3', audio: 'auto' },
  christine_m2_boss_07: { speaker: 'CHRISTINE', text: "Swim faster, Michael. Oh, you can't. You never could.", file: 'audio/voice/level-1/christine_m2_boss_07.mp3', audio: 'auto' },
  christine_m2_boss_08: { speaker: 'CHRISTINE', text: 'Come give Mommy a hug.', file: 'audio/voice/level-1/christine_m2_boss_08.mp3', audio: 'auto' },
  christine_m2_boss_09: { speaker: 'CHRISTINE', text: 'Why do you always leave the room when your friends call you?', file: 'audio/voice/level-1/christine_m2_boss_09.mp3', audio: 'auto' },
  christine_m2_defeat: { speaker: 'CHRISTINE', text: 'WHO SHIT IN MY PANTS!?', file: 'audio/voice/level-1/christine_m2_defeat.mp3', audio: 'auto' },
  // Level 1 clubhouse enemies (FINAL, approved by Lenny Dec 16, 2026)
  enemy_m2_walt_01: { speaker: 'WALT', text: "I fought in a war! I don't remember which one!", file: 'audio/voice/level-1/enemy_m2_walt_01.mp3', audio: 'auto' },
  enemy_m2_walt_02: { speaker: 'WALT', text: "My hip! That's the new one!", file: 'audio/voice/level-1/enemy_m2_walt_02.mp3', audio: 'auto' },
  enemy_m2_juicebro_01: { speaker: 'JUICE BRO', text: "Bro. You're in my light.", file: 'audio/voice/level-1/enemy_m2_juicebro_01.mp3', audio: 'auto' },
  enemy_m2_juicebro_02: { speaker: 'JUICE BRO', text: "Leg day was yesterday. Today's YOU day.", file: 'audio/voice/level-1/enemy_m2_juicebro_02.mp3', audio: 'auto' },
  enemy_m2_juicebro_03: { speaker: 'JUICE BRO', text: 'Do you even work out, bro!?', file: 'audio/voice/level-1/enemy_m2_juicebro_03.mp3', audio: 'auto' },
  enemy_m2_gary_01: { speaker: 'GARY', text: "I have the right of way! I'm seventy-nine!", file: 'audio/voice/level-1/enemy_m2_gary_01.mp3', audio: 'auto' },
  enemy_m2_gary_02: { speaker: 'GARY', text: "Hold on. Hold on. I'm coming back around.", file: 'audio/voice/level-1/enemy_m2_gary_02.mp3', audio: 'auto' },
  enemy_m2_gary_03: { speaker: 'GARY', text: 'Get the fuck outta the way!', file: 'audio/voice/level-1/enemy_m2_gary_03.mp3', audio: 'auto' },
  // Dec 19 playtest (Lenny): rage line after the Tesla dies; bicep jiggles after each drain hit
  shelly_m2_tesla_rage: { speaker: 'SHELLY', text: "My Tesla's dead. Somebody's paying for this.", file: 'audio/voice/level-1/shelly_m2_tesla_rage.mp3', audio: 'auto' },
  christine_m2_bicep_jiggles: { speaker: 'CHRISTINE', text: 'Feel the power of my bicep jiggles!', file: 'audio/voice/level-1/christine_m2_bicep_jiggles.mp3', audio: 'auto' },
  // Batch 12 (Dec 19, 2026)
  // Dec 19: VibeVoice en-Shelly_man placeholder lines (Lenny OK'd as temporary until Fish Shelly1 credits reset)
  shelly_m3_getting_dark: { speaker: 'SHELLY', text: "Sun's dropping fast. It's gonna be pitch black out here soon.", file: 'audio/voice/level-2/shelly_m3_getting_dark.mp3', audio: 'auto' },
  shelly_m3_need_distraction: { speaker: 'SHELLY', text: "Only way I'm getting that flashlight is if I get these two fighting.", file: 'audio/voice/level-2/shelly_m3_need_distraction.mp3', audio: 'auto' },
  shelly_m4_elmo_dagwood: { speaker: 'SHELLY', text: "Look at you, Mo Mo... almost as good as a Dagwood.", file: 'audio/voice/level-2/shelly_m4_elmo_dagwood.mp3', audio: 'auto' },
  gavin_m2_close_door: { speaker: 'GAVIN', text: 'Close the fucking door!', file: 'audio/voice/level-1/gavin_m2_close_door.mp3', audio: 'auto' },
  shelly_cp_369: { speaker: 'SHELLY', text: 'Three six nine.', file: 'audio/voice/shelly/shelly_cp_369.mp3', audio: 'auto' },
  shelly_cp_369_fine: { speaker: 'SHELLY', text: 'Three six nine, damn she fine.', file: 'audio/voice/shelly/shelly_cp_369_fine.mp3', audio: 'auto' },
  fourhands_m3_wrong_sunset: { speaker: 'FOUR HANDS', text: 'Yeah, real nice sunset. Shut up, Shelly.', file: 'audio/voice/level-2/fourhands_m3_wrong_sunset.mp3', audio: 'auto' },
  fourhands_m3_wrong_degree: { speaker: 'FOUR HANDS', text: 'Damn right. Masters degree!', file: 'audio/voice/level-2/fourhands_m3_wrong_degree.mp3', audio: 'auto' },
  alicia_m3_wrong_engaged: { speaker: 'ALICIA', text: "We're not doing that today, Shelly.", file: 'audio/voice/level-2/alicia_m3_wrong_engaged.mp3', audio: 'auto' },
  shelly_m4_time_traveling: { speaker: 'SHELLY', text: 'I am time traveling, son!', file: 'audio/voice/level-2/shelly_m4_time_traveling.mp3', audio: 'auto' },
  mort_m4_mash_fest: { speaker: 'MORT', text: 'You missed the mayonnaise midget mash fest!', file: 'audio/voice/level-2/mort_m4_mash_fest.mp3', audio: 'auto' },
  fourhands_m4_jim_01: { speaker: 'FOUR HANDS', text: 'FUCK YOU, JIM!', file: 'audio/voice/level-2/fourhands_m4_jim_01.mp3', audio: 'auto' },
  fourhands_m4_jim_02: { speaker: 'FOUR HANDS', text: "JIM'S A FUCKIN' QUEER!", file: 'audio/voice/level-2/fourhands_m4_jim_02.mp3', audio: 'auto' },
  jim_m4_honey_badger: { speaker: 'JIM', text: "You hear that? That damn honey badger's out there talking shit again. Did you hear anything?", file: 'audio/voice/level-2/jim_m4_honey_badger.mp3', audio: 'auto' },
  shelly_m4_jim_nothing: { speaker: 'SHELLY', text: "Nope. Didn't hear a thing.", file: 'audio/voice/level-2/shelly_m4_jim_nothing.mp3', audio: 'auto' },
  // ---- Final Level: Shelly's new house (Mission 4, "It's My Day"), story/voice-lines.md "Ending: Shelly's new house" ----
  gavin_end_01: { speaker: 'GAVIN', text: "What's up, my nikka!?", file: 'audio/voice/final-level/gavin_end_01.mp3', audio: 'auto' },
  shelly_end_01: { speaker: 'SHELLY', text: 'How do you like the new house?', file: 'audio/voice/final-level/shelly_end_01.mp3', audio: 'auto' },
  gavin_end_02: { speaker: 'GAVIN', text: 'We got a new house?', file: 'audio/voice/final-level/gavin_end_02.mp3', audio: 'auto' },
  gavin_end_03: { speaker: 'GAVIN', text: "Oh sweet! Hey MA! You've got to get out here and see the new house!", file: 'audio/voice/final-level/gavin_end_03.mp3', audio: 'auto' },
  shelly_end_destiny_fine: { speaker: 'SHELLY', text: 'Three six nine, DAAAMN you fine!', file: 'audio/voice/final-level/shelly_end_destiny_fine.mp3', audio: 'auto' },
  destiny_end_01: { speaker: 'CHASTITY', text: 'Thanks sweetheart. Keep watching your TikTok. Chastity needs to drain your daddy.', file: 'audio/voice/final-level/destiny_end_01.mp3', audio: 'auto' },
  destiny_end_02: { speaker: 'CHASTITY', text: 'Anyway, quantum entanglement is when two particles become linked so that measuring one instantly determines the state of the other, no matter how far apart they are. Even across the universe, they behave as a single system.', file: 'audio/voice/final-level/destiny_end_02.mp3', audio: 'auto' },
  shelly_end_02: { speaker: 'SHELLY', text: "I'm going to quantum entangle that pussy.", file: 'audio/voice/final-level/shelly_end_02.mp3', audio: 'auto' },
  shelly_cp_close_door: { speaker: 'SHELLY', text: "Close the fuckin' door!", file: 'audio/voice/shelly/shelly_cp_close_door.mp3', audio: 'auto' },
  // ---- Level 2: first meeting with George at the Taj Ma"Paul" door (story/voice-lines.md, missions.md steps 16-17) ----
  george_m4_hold_it: { speaker: 'GEORGE', text: "Whoa whoa whoa. Hold it. I keep an eye on things. Bill's place. Paul's place. Nobody gets to Paul's without goin' through George.", file: 'audio/voice/level-2/george_m4_hold_it.mp3', audio: 'auto' },
  shelly_m4_bills_on_fire: { speaker: 'SHELLY', text: "Bill's place is on fire.", file: 'audio/voice/level-2/shelly_m4_bills_on_fire.mp3', audio: 'auto' },
  george_m4_one_eye: { speaker: 'GEORGE', text: "...I keep one eye on things.", file: 'audio/voice/level-2/george_m4_one_eye.mp3', audio: 'auto' },
  shelly_m4_your_face: { speaker: 'SHELLY', text: "What happened to your face?", file: 'audio/voice/level-2/shelly_m4_your_face.mp3', audio: 'auto' },
  george_m4_motorcycle: { speaker: 'GEORGE', text: "Motorcycle. Asphalt. Evan Williams. In that order. No, wait. Evan Williams first.", file: 'audio/voice/level-2/george_m4_motorcycle.mp3', audio: 'auto' },
  george_m4_quit_doctors: { speaker: 'GEORGE', text: "Doctor said quit drinkin'. So I quit doctors.", file: 'audio/voice/level-2/george_m4_quit_doctors.mp3', audio: 'auto' },
  george_m4_two_moons: { speaker: 'GEORGE', text: "You know there's really two moons, right? They only show you one. I seen both. Usually around beer nine.", file: 'audio/voice/level-2/george_m4_two_moons.mp3', audio: 'auto' },
  george_m4_shotgun: { speaker: 'GEORGE', text: "Last month I brought my shotgun to a party. Fell down the stairs holdin' it. Real wake-up call. So I didn't bring the gun.", file: 'audio/voice/level-2/george_m4_shotgun.mp3', audio: 'auto' },
  george_m4_no_pass: { speaker: 'GEORGE', text: "Nobody gets past George. Not you, not Bill, not the second moon.", file: 'audio/voice/level-2/george_m4_no_pass.mp3', audio: 'auto' },
  george_m4_seek_hermit: { speaker: 'GEORGE', text: "You want advice, go west. There's a wise hermit out there. Knows everything. Won't shut up about it.", file: 'audio/voice/level-2/george_m4_seek_hermit.mp3', audio: 'auto' },
};

const voiceCache = new Map();
let manifestP = null;
// audio/voice/manifest.json lists the recordings that are really there, so a missing recording never causes a failed request
function voiceManifest() { if (!manifestP) manifestP = fetch('audio/voice/manifest.json').then((r) => r.ok ? r.json() : []).catch(() => []); return manifestP; }
function voiceFile(file) {
  if (!voiceCache.has(file)) voiceCache.set(file, voiceManifest().then((list) => list.includes(file) ? fetch(file).then((r) => {
    const type = r.headers.get('content-type') || '';
    if (!r.ok || /text\/html/.test(type)) return null;   // dev servers answer missing files with 404 (or an HTML page)
    return r.blob().then((b) => URL.createObjectURL(b));
  }).catch(() => null) : null).catch(() => null));
  return voiceCache.get(file);
}

// Show a line as a subtitle (and play its audio when it exists). Returns the seconds it stays on screen.
export function makeSay(el, sfx) {
  let timer = 0, current = null, pending = false, seqId = 0;
  const playAudio = (url, key, id, baseDur) => {
    if (id !== seqId || el.dataset.key !== key) return;
    const a = new Audio(url);
    current = a;
    pending = false;
    const onDone = () => { if (current === a) current = null; };
    a.addEventListener('ended', onDone);
    a.addEventListener('error', onDone);
    a.addEventListener('loadedmetadata', () => {
      if (id === seqId && el.dataset.key === key && Number.isFinite(a.duration) && a.duration > baseDur) {
        clearTimeout(timer);
        timer = setTimeout(() => el.classList.remove('show'), (a.duration + 0.25) * 1000);
      }
    });
    a.play().catch(onDone);
  };
  const say = function (key, seconds) {
    const L = LINES[key];
    if (!L) { console.warn('No line for', key); return 0; }
    const dur = seconds || Math.max(1.8, L.text.split(' ').length * 0.38 + 0.6);
    const id = ++seqId;
    el.innerHTML = '<b>' + L.speaker + ':</b> ' + L.text;
    el.dataset.key = key;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), dur * 1000);
    if (current) { try { current.pause(); } catch (_) {} current = null; }
    pending = false;
    if (L.audio === 'auto') {
      // play the recording if it has been added; otherwise the subtitle alone (a missing file is not an error)
      if (!sfx || sfx.on) {
        pending = true;
        voiceFile(L.file).then((url) => {
          if (id !== seqId) return;
          if (url && el.dataset.key === key) playAudio(url, key, id, dur);
          else pending = false;
        });
      }
    } else if (L.audio && (!sfx || sfx.on)) { playAudio(L.file, key, id, dur); }
    return dur;
  };
  say.current = () => current;   // the Audio element of the line being spoken (null if subtitle-only), so callers can wait for it to finish
  say.playing = () => !!(pending || (current && !current.paused && !current.ended));
  say.busy = () => say.playing() || el.classList.contains('show');
  say.stop = () => { seqId++; pending = false; clearTimeout(timer); el.classList.remove('show'); if (current) { try { current.pause(); } catch (_) {} current = null; } };
  return say;
}

// Shelly's idle catchphrase ("This and this.") when standing still on foot for > 5 seconds.
export function makeIdleChatter(trigger, opts = {}) {
  const threshold = opts.threshold || 5.0;
  const cooldownSec = opts.cooldown || 25.0;
  let idleT = 0, cd = 0, lastX = null, lastZ = null, firedSinceMove = false, count = 0;
  return {
    reset() { idleT = 0; firedSinceMove = false; lastX = null; lastZ = null; },
    step(dt, s) {
      if (cd > 0) cd = Math.max(0, cd - dt);
      if (!s || !s.active) { idleT = 0; lastX = s ? s.x : null; lastZ = s ? s.z : null; return false; }
      const moved = s.moving || (lastX !== null && Math.hypot(s.x - lastX, s.z - lastZ) > 0.03);
      lastX = s.x; lastZ = s.z;
      if (moved) { idleT = 0; firedSinceMove = false; return false; }
      if (s.busy) { idleT = 0; return false; }
      idleT += dt;
      if (idleT > threshold && !firedSinceMove && cd <= 0) {
        firedSinceMove = true;
        cd = cooldownSec;
        idleT = 0;
        count++;
        const key = Math.random() < 0.5 ? 'shelly_cp_this_and_this' : 'shelly_cp_this_and_this_02';
        trigger(key);
        return true;
      }
      return false;
    },
    state() { return { idleT: +idleT.toFixed(2), cd: +cd.toFixed(2), firedSinceMove, count }; },
  };
}

// Shelly's random catchphrases for combat/action quips (Dec 19). Destiny's ending line shelly_end_destiny_fine is kept separate.
export const SHELLY_QUIPS = ['shelly_cp_369', 'shelly_cp_369_fine', 'shelly_cp_threaten', 'shelly_cp_smell_this', 'shelly_cp_my_day', 'shelly_cp_backpack'];
export function randomShellyQuip() { return SHELLY_QUIPS[Math.floor(Math.random() * SHELLY_QUIPS.length)]; }
