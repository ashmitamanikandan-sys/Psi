import { ACADEMY_CHAPTERS_PART1, AcademyChapter } from './academyChaptersPart1';
import { ACADEMY_CHAPTERS_PART2 } from './academyChaptersPart2';

export type { AcademyChapter, AcademyQuestion } from './academyChaptersPart1';

export const ACADEMY_CHAPTERS: AcademyChapter[] = [
  ...ACADEMY_CHAPTERS_PART1,
  ...ACADEMY_CHAPTERS_PART2,
];
