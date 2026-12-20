// The blocklist every word file is built with (npm run words, npm run defs).
//
// Slurs, swear words and sexual words. Kept out of both lists so no player is
// ever shown one or nudged to type one. Add to it rather than remove.
export const BLOCK = new Set(`
  anal anus arse arses ass asses bitch bitchy bonk boob boobs booby bugger butt butts
  chink chinks clit cock cocks coon coons cunt cunts crap craps damn dago dagoes dagos dick dicks dike dikes dildo dyke dykes
  fag fags faggot fagot fart farts feck fuck fucks fucked fucker gook gooks gay gays goy goyim gyp gyps
  homo homos honky hooker horny hump humps jap japs jew jews jism jizz kike kikes kraut krauts
  lesbo lez lezzy milf negro nig nigga nips nookie nooky orgy paki pakis pecker penis piss pissed pisses poof poofs poon poop porn porno
  prick pricks pube pubes pussy queer queers rape raped raper rapes rapist sex sexy shag shags shit shits shitty skank slag slut sluts smut
  spic spics spick spik sperm tit tits titty turd turds twat twats wank wanks wanker whore whores wog wogs wop wops
`.trim().split(/\s+/))
