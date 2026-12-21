// The blocklist every word file is built with (npm run words, npm run defs).
//
// Slurs, swear words and sexual words. Kept out of both lists so no player is
// ever shown one or nudged to type one. Add to it rather than remove.
// The lists keep a blocked word's forms unless they are listed too (CUM and
// CUMS, FART and FARTING), so list the forms. Not every word that starts with
// one is a form: ASSESS, BUTTER, SPICY and TITTER stay.
export const BLOCK = new Set(`
  anal anus arse arses ass asses bitch bitchy bonk boob boobs booby bugger butt butts
  chink chinks clit cock cocks coon coons cunt cunts crap craps damn dago dagoes dagos dick dicks dike dikes dildo dyke dykes
  fag fags faggot fagot fart farts feck fuck fucks fucked fucker gook gooks gay gays goy goyim gyp gyps
  homo homos honky hooker horny hump humps jap japs jew jews jism jizz kike kikes kraut krauts
  lesbo lez lezzy milf negro nig nigga nips nookie nooky orgy paki pakis pecker penis piss pissed pisses poof poofs poon poop porn porno
  prick pricks pube pubes pussy queer queers rape raped raper rapes rapist sex sexy shag shags shit shits shitty skank slag slut sluts smut
  spic spics spick spik sperm tit tits titty turd turds twat twats wank wanks wanker whore whores wog wogs wop wops
  anuses arsed arsing bitched bitchier bitching bonked bonking bonks boobed boobing buggered buggering buggery
  clits crapped crapping crappy cum cums cumming damned damning damns dickhead dildos fagging faggoting fagoting fagots
  farted farting fucking gayer gypped gypping gypsy humped humping milfs niggas pisser poofter pooped pooping poops
  queered queerer queering rapers raping sexed sexes sexier sexing slags slutty smuts smutty sperms tosser
  wanked wanking whoring
`.trim().split(/\s+/))
