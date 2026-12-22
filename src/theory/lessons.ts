import { Chord, Note, Scale } from 'tonal';
import { chromaOf, pretty, prettyList } from './notes';
import { ascending, chordPhrase, invert, keyOfMidi, midiOfKey, progressionPhrase, scalePhrase, type Phrase } from './phrases';
import type { TopicId } from './questions';

/** Something to look at on the piano and to listen to. */
export interface Example {
  label: string;
  /** Written below the piano, e.g. "A – C – E". */
  caption: string;
  /** Piano keys to light up; the first one is the root. */
  keys: readonly number[];
  sound: Phrase;
  /** For progressions: the chords in order, lit one at a time. `keys` then covers all of them. */
  chords?: readonly ProgressionChord[];
}

export interface ProgressionChord {
  name: string;
  /** Its notes, e.g. "F – A – C". */
  caption: string;
  keys: readonly number[];
  /** The key that is the chord's root; not always the lowest one. */
  root: number;
  sound: Phrase;
}

export interface LessonStep {
  title: string;
  text: string;
  examples: readonly Example[];
}

const keysOf = (midi: readonly number[]) => [...new Set(midi)].map(keyOfMidi);

function scale(root: string, type: string, label = `${pretty(root)} ${type}`): Example {
  const { notes } = Scale.get(`${root} ${type}`);
  return { label, caption: prettyList(notes), keys: keysOf(ascending([...notes, root])), sound: scalePhrase(notes) };
}

function chord(symbol: string, label = pretty(symbol)): Example {
  const { notes } = Chord.get(symbol);
  return { label, caption: prettyList(notes), keys: keysOf(ascending(notes)), sound: chordPhrase(notes) };
}

function interval(root: string, name: string, label: string): Example {
  const notes = [root, Note.transpose(root, name)];
  return { label, caption: prettyList(notes), keys: keysOf(ascending(notes)), sound: chordPhrase(notes) };
}

/** A line of single notes with octaves, e.g. "A4 C5 A4". */
function line(label: string, notes: string, caption = prettyList(notes.replace(/\d/g, '').split(' '))): Example {
  const midi = notes.split(' ').map((n) => Note.midi(n) ?? midiOfKey(0));
  return { label, caption, keys: keysOf(midi), sound: midi.map((n) => [n]) };
}

function progression(label: string, symbols: string): Example {
  const chords = symbols.split(' ').map((symbol) => {
    const { notes } = Chord.get(symbol);
    const sound = progressionPhrase([notes]);
    // The bass note lies below the visible piano, so only the chord itself can light up.
    const keys = keysOf((sound[0] ?? []).slice(1));
    return { name: pretty(symbol), caption: prettyList(notes), keys, root: chromaOf(notes[0] ?? ''), sound };
  });
  return {
    label,
    caption: chords.map((c) => c.name).join(' – '),
    keys: [...new Set(chords.flatMap((c) => c.keys))],
    sound: chords.flatMap((c) => c.sound),
    chords,
  };
}

/** One inversion of a chord. */
function inversion(symbol: string, index: number, label: string): Example {
  const { notes } = Chord.get(symbol);
  const inverted = invert(notes, index);
  const keys = keysOf(ascending(inverted));
  const rootAt = (notes.length - index) % notes.length;
  // The first key gets the root mark.
  return { label, caption: prettyList(inverted), keys: [...keys.slice(rootAt), ...keys.slice(0, rootAt)], sound: chordPhrase(inverted) };
}

/** Chords in fixed voicings, e.g. "Fm:F4,Ab4,C5 Db:F4,Ab4,Db5". */
function voicings(label: string, chordsText: string): Example {
  const chords = chordsText.split(' ').map((text) => {
    const [symbol = '', list = ''] = text.split(':');
    const names = list.split(',');
    const midi = names.map((n) => Note.midi(n) ?? midiOfKey(0));
    const keys = keysOf(midi);
    const rootChroma = chromaOf(Chord.get(symbol).tonic ?? '');
    return {
      name: pretty(symbol),
      caption: prettyList(names.map((n) => n.replace(/\d/, ''))),
      keys,
      root: keys.find((k) => k % 12 === rootChroma) ?? 0,
      sound: [midi, midi],
    };
  });
  return {
    label,
    caption: chords.map((c) => c.name).join(' – '),
    keys: [...new Set(chords.flatMap((c) => c.keys))],
    sound: chords.flatMap((c) => c.sound),
    chords,
  };
}

export const LESSONS: Readonly<Record<TopicId, readonly LessonStep[]>> = {
  'minor-scales': [
    {
      title: 'Seven notes, one home',
      text: 'A scale is a set of seven notes with one home note, the root. Basslines and pads that stay inside the same scale sound like they belong together. A minor is the easiest one to see: it uses only the white keys.',
      examples: [scale('A', 'minor')],
    },
    {
      title: 'The pattern',
      text: 'A half step (H) is the very next key, black or white. A whole step (W) skips one key. Natural minor is always W-H-W-W-H-W-W, so you can start on any key and count. Each letter from A to G appears exactly once, which is why D minor has a B♭ and not an A♯.',
      examples: [scale('D', 'minor'), scale('F', 'minor')],
    },
    {
      title: 'What makes it dark',
      text: 'Compared to the major scale on the same root, three notes are a half step lower: the 3rd, the 6th and the 7th. G major has B, E and F♯. G minor has B♭, E♭ and F. Play both and listen for those three.',
      examples: [scale('G', 'minor'), scale('G', 'major')],
    },
    {
      title: 'In a track',
      text: 'You rarely need all seven notes at once. A bassline can stay on the root and only touch the ♭7 below it or the ♭3 above it. Tap the keys and try your own.',
      examples: [line('A minor bassline', 'A4 A4 G4 A4 A4 C5 A4 G4', 'A = root, G = ♭7, C = ♭3')],
    },
  ],
  'major-scales': [
    {
      title: 'The reference scale',
      text: 'Musicians describe every other scale by how it differs from major. That is why it is worth knowing, even if your tracks are mostly in minor. C major uses only the white keys.',
      examples: [scale('C', 'major')],
    },
    {
      title: 'The pattern',
      text: 'A half step (H) is the very next key, a whole step (W) skips one. Major is always W-W-H-W-W-W-H. The two half steps sit between the 3rd and 4th note, and between the 7th note and the root.',
      examples: [scale('C', 'major'), scale('E', 'major')],
    },
    {
      title: 'Why there are sharps and flats',
      text: 'Start on G and play only white keys: the 7th note, F, is a whole step below G. The pattern needs a half step there, so F becomes F♯. In F major the 4th note would be too high, so B becomes B♭.',
      examples: [scale('G', 'major'), scale('F', 'major')],
    },
  ],
  'ear-training': [
    {
      title: 'Same note, different height',
      text: 'After twelve half steps the note names start again. Two notes with the same name are one or more octaves apart and sound alike, just higher or lower. Here you only need the name, not the octave.',
      examples: [line('Three times C', 'C4 C5 C4'), line('Three times A', 'A4 A5 A4')],
    },
    {
      title: 'Learn one note by heart',
      text: 'Naming a note out of nowhere is hard, so begin with an anchor. Pick one note, for example A, and hum it several times a day before you check it here. After a while you can call it up from memory.',
      examples: [line('Your anchor A', 'A4 A4 A4', 'A')],
    },
    {
      title: 'Measure from the anchor',
      text: 'When you hear an unknown note, hum your anchor and judge the distance. Is it the same, a small step, or a big jump? After each answer, play the other options too: comparing them trains your ear the most.',
      examples: [line('A, then C', 'A4 C5'), line('A, then E', 'A4 E5'), line('A, then G♯', 'A4 G#5')],
    },
  ],
  intervals: [
    {
      title: 'Counting the distance',
      text: 'An interval is the distance between two notes. Count the half steps, also called semitones, and include the black keys. From A to C there are three: A♯, B, C. That is a minor 3rd.',
      examples: [interval('A', '3m', 'A to C')],
    },
    {
      title: 'Number and quality',
      text: 'The number counts letters, including the first: A to C is A, B, C, so some kind of 3rd. The quality tells the exact size. A minor 3rd has 3 semitones, a major 3rd has 4. Only this one half step separates a dark chord from a bright one.',
      examples: [interval('A', '3m', 'Minor 3rd'), interval('A', '3M', 'Major 3rd')],
    },
    {
      title: 'Every interval has a sound',
      text: 'A minor 2nd rubs, a perfect 5th is hollow and stable, a tritone wants to move on. The sound stays the same from any starting note, so what you learn from A also works from F.',
      examples: [
        interval('A', '2m', 'Minor 2nd'),
        interval('A', '5P', 'Perfect 5th'),
        interval('A', '5d', 'Tritone'),
        interval('F', '5P', '5th from F'),
      ],
    },
    {
      title: 'Why it matters',
      text: 'Scales and chords are stacks of intervals. A minor chord is root, minor 3rd and perfect 5th. Add a minor 7th and you have the classic dub techno stab.',
      examples: [chord('Am'), chord('Am7')],
    },
  ],
  triads: [
    {
      title: 'Three notes, stacked',
      text: 'A triad has a root, a 3rd and a 5th. Take a scale, start on the root, skip a note, play one, skip one, play one. In A minor that gives A, C and E.',
      examples: [chord('Am', 'A minor chord')],
    },
    {
      title: 'Major or minor',
      text: 'Both have the perfect 5th, 7 semitones above the root. The note in the middle decides: 4 semitones above the root sounds bright (major), 3 sound dark (minor).',
      examples: [chord('Cm', 'C minor'), chord('C', 'C major')],
    },
    {
      title: 'Diminished',
      text: 'Lower the 5th of a minor chord by a half step, and you get a diminished chord: 3 and 6 semitones above the root. It sounds unstable, which makes it useful for tension.',
      examples: [chord('Bdim', 'B diminished'), chord('Bm', 'B minor')],
    },
  ],
  'chords-in-key': [
    {
      title: 'Chords from one scale',
      text: 'You can build a chord on every note of a scale by always skipping one note. All seven chords only use notes of the scale, so they fit together and fit a bassline in the same key.',
      examples: [chord('Am', 'On A'), chord('Dm', 'On D'), chord('F', 'On F')],
    },
    {
      title: 'Roman numerals',
      text: 'The numeral says on which note of the scale the chord is built. Upper case means major, lower case minor, and ° diminished. Every natural minor key has the same row: i, ii°, III, iv, v, VI, VII.',
      examples: [progression('All of A minor', 'Am Bdim C Dm Em F G')],
    },
    {
      title: 'Major keys',
      text: 'Major keys have a different row: I, ii, iii, IV, V, vi, vii°. Because the numerals stay the same in every key, you can move an idea to another key without thinking it up again.',
      examples: [progression('All of C major', 'C Dm Em F G Am Bdim')],
    },
  ],
  progressions: [
    {
      title: 'A loop of chords',
      text: 'A progression is a series of chords, written as numerals. i – VI – VII – i in A minor means: Am, F, G, and back to Am. The i is home, the other chords lead away and back.',
      examples: [progression('i – VI – VII – i', 'Am F G Am')],
    },
    {
      title: 'Follow the bass',
      text: 'To recognise a progression by ear, listen to the lowest note first. Here it always plays the root of the chord. Ask yourself how far it moves, and whether it returns home.',
      examples: [progression('i – iv – i – v', 'Am Dm Am Em'), progression('i – VI – III – VII', 'Am F C G')],
    },
    {
      title: 'Dub stabs',
      text: 'Dub techno often needs only one rich chord. Add the ♭7 to a minor chord for a minor 7. Add the 9th as well, which is the 2nd an octave higher, for a minor 9. Played short through a long delay, it can carry a whole track.',
      examples: [chord('Am7', 'A minor 7'), chord('Am9', 'A minor 9')],
    },
  ],
  'chords-by-ear': [
    {
      title: 'Dark or bright',
      text: 'Minor and major chords share the root and the 5th. Only the 3rd in the middle moves by a half step, and that changes the whole mood. Don’t count notes, just ask yourself: dark or bright?',
      examples: [chord('Am', 'A minor'), chord('A', 'A major')],
    },
    {
      title: 'Minor 7: softer',
      text: 'Add the ♭7 on top of a minor chord. It stays dark, but loses its edge and sounds smoother. This is the chord behind many deep and dub techno stabs.',
      examples: [chord('Am', 'A minor'), chord('Am7', 'A minor 7')],
    },
    {
      title: 'Minor 9: wider',
      text: 'Add the 9th as well, and the chord gets wide and a bit dreamy. The quiz starts with minor and major. Minor 7 joins once you know those two well, and minor 9 after that.',
      examples: [chord('Am7', 'A minor 7'), chord('Am9', 'A minor 9')],
    },
  ],
  inversions: [
    {
      title: 'Same notes, another bass',
      text: 'You can put any note of a chord at the bottom, and it stays the same chord. With the root at the bottom it is in root position, with the 3rd in 1st inversion, and with the 5th in 2nd inversion. Only the lowest note decides.',
      examples: [inversion('Fm', 0, 'Root position'), inversion('Fm', 1, '1st inversion'), inversion('Fm', 2, '2nd inversion')],
    },
    {
      title: 'How they sound',
      text: 'Root position stands firm. The 1st inversion is lighter and leans forward. The 2nd floats, as if it wants to move on. Listen for the wide gap, a 4th: it sits at the top in the 1st inversion and at the bottom in the 2nd.',
      examples: [inversion('C', 0, 'C root position'), inversion('C', 1, 'C 1st inversion'), inversion('C', 2, 'C 2nd inversion')],
    },
    {
      title: 'Voice leading: small steps',
      text: 'With inversions you can go from chord to chord without jumping. From F minor to D♭ major, F and A♭ can stay where they are and only C moves up to D♭. That is voice leading, and it makes pads and stabs sound smooth.',
      examples: [voicings('Jumping', 'Fm:F4,Ab4,C5 Db:Db4,F4,Ab4'), voicings('Smooth', 'Fm:F4,Ab4,C5 Db:F4,Ab4,Db5')],
    },
    {
      title: 'A whole loop',
      text: 'This is i – VI – III – VII in F minor. Watch how little the keys move in the smooth version. The quiz starts with inversions, and voice leading joins once you know all three well.',
      examples: [voicings('All root positions', 'Fm:F4,Ab4,C5 Db:Db4,F4,Ab4 Ab:Ab4,C5,Eb5 Eb:Eb4,G4,Bb4'), voicings('Smooth loop', 'Fm:F4,Ab4,C5 Db:F4,Ab4,Db5 Ab:Eb4,Ab4,C5 Eb:Eb4,G4,Bb4')],
    },
  ],
  'advanced-chords': [
    {
      title: 'Sus: no 3rd',
      text: 'The 3rd makes a chord dark or bright. A sus chord swaps it for the 2nd or the 4th, so it is neither. That sounds open and a bit unresolved, which is great for stabs and pads that shouldn’t give away the mood.',
      examples: [chord('Cm', 'C minor'), chord('Csus2', 'C sus2'), chord('Csus4', 'C sus4')],
    },
    {
      title: 'Diminished: tension',
      text: 'Take a minor chord and lower the 5th by a half step. Root and ♭5 are now a tritone apart, and the chord feels like it could fall over. Use it briefly, right before you return to your home chord.',
      examples: [chord('Cm', 'C minor'), chord('Cdim', 'C diminished')],
    },
    {
      title: 'Major 7 and dominant 7',
      text: 'Both are a major chord plus one note. The 7th, a half step below the octave, makes it warm and dreamy, as in melodic techno. The ♭7 makes it bluesy and restless, which you hear more in house.',
      examples: [chord('C', 'C major'), chord('Cmaj7', 'C major 7'), chord('C7', 'C dominant 7')],
    },
    {
      title: 'Minor 11: deep and wide',
      text: 'Minor 11 is a minor 9 with the 11th on top, which is the 4th an octave up. It is a classic dub techno sound. The quiz starts with sus2 and sus4, and the other chords join one at a time as you get better.',
      examples: [chord('Cm9', 'C minor 9'), chord('Cm11', 'C minor 11')],
    },
  ],
  modes: [
    {
      title: 'Minor with one note changed',
      text: 'Dorian and Phrygian are close relatives of natural minor. Each differs from it by a single note, and that note gives the mode its colour.',
      examples: [scale('D', 'minor')],
    },
    {
      title: 'Dorian: raised 6th',
      text: 'Raise the 6th note of natural minor by a half step. In D that turns B♭ into B. It still sounds minor, but lighter and more groovy.',
      examples: [scale('D', 'dorian', 'D Dorian'), scale('D', 'minor')],
    },
    {
      title: 'Phrygian: flat 2nd',
      text: 'Lower the 2nd note of natural minor by a half step. In E that turns F♯ into F. This half step right above the root is the tense, dark sound of many harder techno tracks.',
      examples: [scale('E', 'phrygian', 'E Phrygian'), scale('E', 'minor'), line('E Phrygian riff', 'E4 E4 F4 E4 E4 D4 E4 F4')],
    },
  ],
  'relative-keys': [
    {
      title: 'Same notes, different home',
      text: 'A minor and C major use exactly the same seven notes. What differs is the home note, the one everything returns to. Two keys like that are called relative.',
      examples: [scale('A', 'minor'), scale('C', 'major')],
    },
    {
      title: 'Finding the relative',
      text: 'From a minor root, go up 3 semitones to reach the relative major: A up to C. From a major root, go down 3 semitones to reach the relative minor: G down to E.',
      examples: [scale('E', 'minor'), scale('G', 'major')],
    },
    {
      title: 'What it is good for',
      text: 'A melody or sample in C major also fits a track in A minor. You can also move a break from minor to its relative major to brighten it without leaving the notes you already use.',
      examples: [progression('Minor to major', 'Am F C G')],
    },
  ],
};
