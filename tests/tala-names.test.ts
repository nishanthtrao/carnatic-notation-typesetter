import { expect, test } from 'vitest';
import { parse } from '../src/engine';

const talaText = (lang: string, tala: string) => {
  const doc = parse('Language: ' + lang + '\nTala: ' + tala + ',Show\nS: s r g m p\n');
  const meta = doc.blocks.find((b) => b.type === 'meta') as { items: { kind: string; text?: string }[] } | undefined;
  return meta?.items.find((x) => x.kind === 'tala')?.text;
};

test('capu is spelled the way each script writes it', () => {
  expect(talaText('Kannada', 'Khanda Capu')).toBe('ಖಂಡ ಛಾಪು');
  expect(talaText('Telugu', 'Khanda Capu')).toBe('ఖండ చాపు');
  expect(talaText('Tamil', 'Khanda Capu')).toBe('கண்ட சாபு');
  expect(talaText('Malayalam', 'Misra Capu')).toBe('മിശ്ര ചാപ്പ്');
  expect(talaText('Devanagari', 'Misra Capu')).toBe('मिश्र चापु');
});

test('jati names follow each script', () => {
  expect(talaText('Kannada', 'Tisra_Triputa')).toBe('ತ್ರಿಶ್ರ ಜಾತಿ ತ್ರಿಪುಟ');
  expect(talaText('Telugu', 'Catusra_Eka')).toBe('చతురశ్ర జాతి ఏక');
  expect(talaText('Malayalam', 'Sankirna_Jhampa')).toBe('സങ്കീർണ്ണ ജാതി ഝംപ');
  expect(talaText('Tamil', 'Adi')).toBe('ஆதி');
});

test('kalai in each script', () => {
  expect(talaText('Kannada', 'Adi_2_Kalai')).toBe('ಆದಿ (2 ಕಳೆ)');
  expect(talaText('Telugu', 'Adi_2_Kalai')).toBe('ఆది (2 కళ)');
  expect(talaText('Tamil', 'Adi_2_Kalai')).toBe('ஆதி (2 களை)');
  expect(talaText('Malayalam', 'Adi_2_Kalai')).toBe('ആദി (2 കല)');
  expect(talaText('Devanagari', 'Adi_2_Kalai')).toBe('आदि (2 कला)');
});

test('nadai written with the tala', () => {
  expect(talaText('Kannada', 'Adi,Nadai Tisra')).toBe('ಆದಿ (ತ್ರಿಶ್ರ ನಡೆ)');
  expect(talaText('Tamil', 'Adi,Nadai Khanda')).toBe('ஆதி (கண்ட நடை)');
  expect(talaText('Malayalam', 'Adi,Nadai Misra')).toBe('ആദി (മിശ്ര നട)');
  expect(talaText('Telugu', 'Tisra_Adi')).toBe('ఆది (తిశ్ర గతి)');
  expect(talaText('Kannada', 'TisraCapu')).toBe('ತ್ರಿಶ್ರ ಛಾಪು');
});
