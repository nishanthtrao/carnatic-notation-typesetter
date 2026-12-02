/**
 * Tala words as they are usually written in each script.
 *
 * The song details show the tala in the script in use ("Tala: Khanda Capu,Show").
 * Most words come out right by transliterating them, but some scripts have their own
 * spelling, and those are listed here (checked against native-script sources):
 *  - Kannada writes ಛಾಪು (the second cha), ತ್ರಿಶ್ರ, ಚತುರಶ್ರ and ಝಂಪೆ.
 *  - Telugu writes చతురశ్ర.
 *  - Tamil writes plain letters (கண்ட, ஆதி, சங்கீர்ண), without the superscript marks
 *    the transliteration adds for Sanskrit sounds.
 *  - Malayalam writes ചാപ്പ്, ഖണ്ഡ, സങ്കീർണ്ണ, ചതുരശ്ര and തിസ്ര.
 *  - Devanagari writes चतुरश्र and तिस्र.
 *  - kaLai (Adi in 2 kalai) is ಕಳೆ in Kannada, కళ in Telugu, കല in Malayalam and कला
 *    in Devanagari; Tamil களை comes out right by transliteration.
 *  - vilamba (Adi or Rupaka in 2 kalai) is விளம்ப in Tamil and विलम्ब in Devanagari;
 *    Kannada ವಿಳಂಬ, Telugu విళంబ and Malayalam വിളംബ come out right by transliteration.
 *  - gati (the nadai a song is in) is ನಡೆ in Kannada, நடை in Tamil and നട in Malayalam;
 *    Telugu గతి and Devanagari गति come out right by transliteration.
 * Words not listed are transliterated from TALA_WORDS.
 */
export const NATIVE_TALA_WORDS: Record<string, Record<string, string>> = {
  kannada: { capu: 'ಛಾಪು', tisra: 'ತ್ರಿಶ್ರ', catusra: 'ಚತುರಶ್ರ', jhampa: 'ಝಂಪೆ', kalai: 'ಕಳೆ', gati: 'ನಡೆ' },
  telugu: { catusra: 'చతురశ్ర', kalai: 'కళ' },
  tamil: {
    adi: 'ஆதி', khanda: 'கண்ட', sankirna: 'சங்கீர்ண', dhruva: 'த்ருவ', matya: 'மட்ய', jhampa: 'ஜம்ப', gati: 'நடை', vilamba: 'விளம்ப',
  },
  malayalam: { capu: 'ചാപ്പ്', khanda: 'ഖണ്ഡ', sankirna: 'സങ്കീർണ്ണ', catusra: 'ചതുരശ്ര', tisra: 'തിസ്ര', kalai: 'കല', gati: 'നട' },
  devanagari: { catusra: 'चतुरश्र', tisra: 'तिस्र', kalai: 'कला', vilamba: 'विलम्ब' },
};
