/**
 * Words the games never use or accept: slurs, sexual, vulgar and drug words.
 * Shared by tools/build-wordlist.mjs and tools/build-five-guess.mjs.
 */
// Family-friendly game: slurs, sexual, vulgar and drug words are never used.
export const BLOCKLIST = new Set(`
anal anus arse arses ass asses asshole bastard bastards bitch bitched bitches bitchy bollock bollocks
boner boners boob boobs booby booze boozed boozer boozes bugger buggers butt butts chink chinks clit
cock cocks coke coon coons crap crappy cum cunt cunts damn damned damns dago dagos dick dicks dildo
dong dongs dope doped dopes dyke dykes erotic fag fags fagot fagots faggot fart farted farts fuck fucked fucker
fucks gook gooks gyp gypped gyps gypsy heroin homo homos hooker horny hump humped humps incest jap
japs jizz kike kikes kraut krauts lesbo muff nazi nazis negro nigga nigger orgasm orgies orgy paki
pakis pecker penis pimp pimped pimps piss pissed pisses porn porno prick pricks pube pubes pussy
queer queers rape raped raper rapes rapist retard retards scrotum semen sex sexed sexes sexier sexily
sexist sexual sexy shag shags shit shits shitty skank slag slags slut sluts smut spaz spic spics
spunk testes tit tits titty tranny turd turds twat vagina wank wanker whore whores wop wops
`.trim().split(/\s+/));
