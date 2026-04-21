
export type QuestionModel = 'objective' | 'essay' | 'hybrid';

export interface BloomLevel {
  id: string;
  name: string; // e.g., "تذكر", "فهم"
  weight: number; // Percentage weight for this level
}

export interface StudyUnit {
  id: string;
  name: string;
  hours: number; // Number of sessions/hours
}

export type ObjectiveSubType = 'mcq' | 'true-false' | 'matching' | 'completion';

export interface Question {
  id: string;
  text: string;
  unitId: string;
  bloomLevelId: string;
  type: 'objective' | 'essay';
  subType?: ObjectiveSubType;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface AppState {
  subjectName: string;
  totalMarks: number;
  totalQuestions: number;
  model: QuestionModel;
  units: StudyUnit[];
  bloomLevels: BloomLevel[];
  hybridRatio: number;
  questions: Question[]; // The question bank
  trash: Question[]; // The trash bin for soft-deleted questions
  selectedQuestionIds: string[]; // IDs of questions selected for the current exam
  generatedExams: { id: string; name: string; questionIds: string[] }[];
}

export interface CalculationResult {
  unitId: string;
  bloomLevelId: string;
  relativeImportance: number;
  relativeWeight: number;
  numberOfQuestions: number;
  marks: number;
  objectiveMarks?: number; // Added for hybrid
  essayMarks?: number;      // Added for hybrid
}
