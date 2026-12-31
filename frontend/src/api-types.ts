// Tệp này do máy sinh từ mô tả API của máy chủ. Đừng sửa tay, chạy: python -m app.contract

export interface AIStatus {
  enabled: boolean;
  provider: string | null;
  model: string | null;
}

export interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  role: "teacher" | "student" | "tutor" | "admin";
  student_code: string;
  created_at: string;
  last_seen_at: string | null;
  locked_at: string | null;
  email_verified_at: string | null;
  waiting_code: boolean;
  second_factor: boolean;
  teaching: number;
  attempts: number;
}

export interface AnswerIn {
  choice_ids?: number[];
  text?: string;
}

export interface AnswerPhotoOut {
  id: string;
  question_id: number;
  width: number;
  height: number;
  created_at: string;
}

export interface AppealBrief {
  id: number;
  status: "open" | "resolved";
  reason: string;
  reply: string;
  old_points: string;
  new_points: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface AppealIn {
  question_id: number;
  reason: string;
}

export interface AppealOut {
  id: number;
  status: "open" | "resolved";
  reason: string;
  reply: string;
  old_points: string;
  new_points: string | null;
  created_at: string;
  resolved_at: string | null;
  attempt_id: number;
  assignment_id: number;
  assignment_title: string;
  class_name: string;
  student_name: string;
  position: number;
  question_content: string;
  kind: "single" | "multiple" | "essay";
  max_points: string;
}

export interface AppealResolve {
  points: number | string;
  reply: string;
}

export interface AssignmentIn {
  exam_id: number;
  class_id: number;
  title?: string | null;
  opens_at: string;
  closes_at: string;
  duration_minutes: number;
  shuffle_questions?: boolean;
  shuffle_choices?: boolean;
  show_result?: "after_submit" | "after_close" | "never";
  proctoring?: boolean;
  open_book?: boolean;
  allow_review?: boolean;
  allow_photos?: boolean;
  appeal_days?: number;
}

export interface AssignmentOut {
  id: number;
  exam_id: number;
  class_id: number;
  class_name: string;
  course_id: number;
  course_name: string | null;
  title: string;
  description: string;
  opens_at: string;
  closes_at: string;
  duration_minutes: number;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  show_result: "after_submit" | "after_close" | "never";
  proctoring: boolean;
  open_book: boolean;
  allow_review: boolean;
  allow_photos: boolean;
  appeal_days: number;
  question_count: number;
  essay_count: number;
  total_points: string;
  state: "upcoming" | "open" | "closed";
  student_count: number | null;
  started_count: number | null;
  submitted_count: number | null;
  pending_review: number | null;
  open_appeals: number | null;
  average_score: string | null;
  my_status: "not_started" | "in_progress" | "submitted" | "missed" | null;
  my_attempt_id: number | null;
  my_score: string | null;
}

export interface AssignmentStats {
  submitted: number;
  scored: number;
  min_for_discrimination: number;
  mean: number | null;
  median: number | null;
  deviation: number | null;
  lowest: number | null;
  highest: number | null;
  pass_mark: number;
  pass_count: number;
  reliability: number | null;
  average_minutes: number | null;
  histogram: number[];
  chapters: ChapterStat[];
  questions: QuestionStat[];
}

export interface AssignmentUpdate {
  title?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
  duration_minutes?: number | null;
  shuffle_questions?: boolean | null;
  shuffle_choices?: boolean | null;
  show_result?: "after_submit" | "after_close" | "never" | null;
  proctoring?: boolean | null;
  open_book?: boolean | null;
  allow_review?: boolean | null;
  allow_photos?: boolean | null;
  appeal_days?: number | null;
}

export interface AttemptChoice {
  id: number;
  content: string;
}

export interface AttemptClock {
  deadline_at: string;
  server_time: string;
  submitted: boolean;
}

export interface AttemptOut {
  id: number;
  assignment_id: number;
  title: string;
  class_name: string;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  server_time: string;
  proctoring: boolean;
  open_book: boolean;
  photo_limit: number;
  questions: AttemptQuestion[];
  answers: SavedAnswer[];
  photos: AnswerPhotoOut[];
}

export interface AttemptQuestion {
  id: number;
  kind: "single" | "multiple" | "essay";
  content: string;
  images: string[];
  points: string;
  choices: AttemptChoice[];
}

export interface AttemptResult {
  attempt_id: number;
  title: string;
  submitted_at: string | null;
  auto_submitted: boolean;
  score: string | null;
  total_points: string;
  score10: string | null;
  pending: number;
  details_visible: boolean;
  appeal_until: string | null;
  questions: ResultQuestion[];
}

export interface AttemptReview {
  attempt_id: number;
  assignment_id: number;
  assignment_title: string;
  class_name: string;
  student_name: string;
  student_email: string;
  student_code: string;
  started_at: string;
  submitted_at: string | null;
  auto_submitted: boolean;
  score: string | null;
  total_points: string;
  answers: ReviewAnswer[];
  events: EventOut[];
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface ChapterCount {
  chapter: string;
  count: number;
}

export interface ChapterStat {
  chapter: string;
  question_count: number;
  ease: number;
}

export interface ChoiceIn {
  id: number | null;
  content: string;
  is_correct: boolean;
}

export interface ChoiceOut {
  id: number;
  content: string;
  is_correct: boolean;
}

export interface ChoiceStat {
  id: number;
  content: string;
  is_correct: boolean;
  count: number;
}

export interface ClassCreate {
  name: string;
  course_id?: number | null;
  term: number;
  school_year: string;
}

export interface ClassDetail {
  id: number;
  name: string;
  course_id: number | null;
  course_name: string | null;
  course_code: string | null;
  term: number;
  school_year: string;
  teacher_name: string;
  student_count: number;
  code: string | null;
  created_at: string;
  archived: boolean;
  members: MemberResponse[];
  submission_count: number;
}

export interface ClassSummary {
  id: number;
  name: string;
  course_id: number | null;
  course_name: string | null;
  course_code: string | null;
  term: number;
  school_year: string;
  teacher_name: string;
  student_count: number;
  code: string | null;
  created_at: string;
  archived: boolean;
}

export interface ClassUpdate {
  name?: string | null;
  course_id?: number | null;
  term?: number | null;
  school_year?: string | null;
  archived?: boolean | null;
}

export interface CloseAccountIn {
  password: string;
  code?: string;
}

export interface CloseIn {
  collect?: boolean;
}

export interface ComparedAnswer {
  question_id: number;
  position: number;
  content: string;
  images: string[];
  choices: ChoiceOut[];
  first: number[];
  second: number[];
  same: boolean;
  same_wrong: boolean;
  picked_share: number;
}

export interface ComparedAttempts {
  first: IntegrityPerson;
  second: IntegrityPerson;
  review: IntegrityVerdict | null;
  answers: ComparedAnswer[];
}

export interface ConfirmCodeIn {
  purpose: "verify" | "change";
  code: string;
}

export interface CourseCreate {
  name: string;
  code?: string;
}

export interface CourseResponse {
  id: number;
  name: string;
  code: string;
  question_count: number;
  exam_count: number;
  document_count: number;
  class_count: number;
  created_at: string;
}

export interface CourseUpdate {
  name?: string | null;
  code?: string | null;
}

export interface CurrentSession {
  user: UserResponse | null;
}

export interface DocumentOut {
  id: number;
  filename: string;
  char_count: number;
  chunk_count: number;
  created_at: string;
}

export interface EmailChangeIn {
  email: string;
  password: string;
}

export interface EventIn {
  kind: "no_face" | "multi_face" | "phone" | "book" | "tab_hidden" | "fullscreen_exit" | "camera_off" | "paste" | "photo";
  detail?: string;
}

export interface EventOut {
  kind: "no_face" | "multi_face" | "phone" | "book" | "tab_hidden" | "fullscreen_exit" | "camera_off" | "paste" | "photo" | "new_device";
  detail: string;
  at: string;
}

export interface ExamDetail {
  id: number;
  course_id: number;
  course_name: string;
  title: string;
  description: string;
  question_count: number;
  essay_count: number;
  total_points: string;
  assignment_count: number;
  updated_at: string;
  items: ExamItemOut[];
  locked: boolean;
}

export interface ExamIn {
  title: string;
  description?: string;
  items: ExamItemIn[];
}

export interface ExamItemIn {
  question_id: number;
  points: number | string;
}

export interface ExamItemOut {
  question: QuestionOut;
  points: string;
}

export interface ExamSummary {
  id: number;
  course_id: number;
  course_name: string;
  title: string;
  description: string;
  question_count: number;
  essay_count: number;
  total_points: string;
  assignment_count: number;
  updated_at: string;
}

export interface ExtendIn {
  minutes: number;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface GenerateRequest {
  chapter?: string;
  topic?: string;
  kind?: "single" | "multiple" | "essay";
  difficulty?: number;
  count?: number;
}

export interface GradeIn {
  points: number | string;
  feedback?: string;
}

export interface Health {
  status: string;
}

export interface HistoryDetail {
  position: number | null;
  old: string | null;
  new: string | null;
  ai: string | null;
  minutes: number | null;
  reason: string | null;
}

export interface HistoryEntry {
  at: string;
  actor: string;
  action: "graded" | "ai_requested" | "appeal_resolved" | "key_changed" | "attempt_extended" | "attempt_reopened";
  detail: HistoryDetail;
}

export interface ImportResult {
  created: number;
}

export interface IntegrityPerson {
  attempt_id: number;
  full_name: string;
  student_code: string;
  score10: string | null;
  started_at: string;
  submitted_at: string;
}

export interface IntegrityReport {
  ready: boolean;
  submitted: number;
  items: number;
  min_people: number;
  min_items: number;
  compared: number;
  pairs: SimilarPair[];
  leaves: LeaveRow[];
}

export interface IntegrityReviewIn {
  first_id: number;
  second_id?: number | null;
  verdict: "cleared" | "confirmed" | null;
  note?: string;
}

export interface IntegrityVerdict {
  verdict: "cleared" | "confirmed";
  note: string;
  at: string;
}

export interface JoinIn {
  name: string;
}

export interface JoinInfo {
  code: string;
  title: string;
  host: string;
  mode: "together" | "anytime";
  state: "draft" | "open" | "running" | "ended";
  duration_minutes: number;
  question_count: number;
  roster: RosterName[];
  me: string | null;
}

export interface JoinRequest {
  code: string;
}

export interface JoinStatus {
  name: string;
  title: string;
  host: string;
  mode: "together" | "anytime";
  state: "draft" | "open" | "running" | "ended";
  status: "waiting" | "working" | "submitted";
  joined: number;
  starts_at: string | null;
  deadline_at: string | null;
  server_time: string;
}

export interface LeaveRow {
  person: IntegrityPerson;
  leaves: number;
  away_seconds: number;
  checked: number;
  right: number;
  expected: number;
  unusual: boolean;
  review: IntegrityVerdict | null;
}

export interface LockIn {
  reason: string;
}

export interface LogRow {
  id: number;
  at: string;
  action: string;
  actor: string | null;
  actor_id: number | null;
  entity: string;
  entity_id: number | null;
  subject: string | null;
  ip: string;
  detail: Record<string, unknown>;
}

export interface MemberResponse {
  id: number;
  full_name: string;
  email: string | null;
  student_code: string | null;
  joined_at: string;
}

export interface MyTeacherRequest {
  request: TeacherRequestOut | null;
}

export interface Notice {
  id: string;
  kind: "assignment" | "score" | "appeal" | "review" | "closed" | "request";
  title: string;
  detail: string;
  to: string;
  at: string;
}

export interface PasswordOnly {
  password: string;
}

export interface PhotoLinkIn {
  token: string;
}

export interface PhotoLinkOut {
  token: string;
  expires_at: string;
  server_time: string;
}

export interface PhotoPageOut {
  attempt_id: number;
  question_id: number;
  title: string;
  given_name: string;
  number: number;
  limit: number;
  photos: AnswerPhotoOut[];
  expires_at: string;
  server_time: string;
}

export interface PickRequest {
  rules: PickRule[];
  exclude?: number[];
  with_practice?: boolean;
}

export interface PickResult {
  question_ids: number[];
  shortages: string[];
}

export interface PickRule {
  chapter?: string | null;
  difficulty?: number | null;
  kind?: "single" | "multiple" | "essay" | null;
  count: number;
}

export interface PictureOut {
  id: string;
  width: number;
  height: number;
}

export interface PoolChapter {
  chapter: string;
  total: number;
  open: number;
  hidden: number;
}

export interface PoolIn {
  chapter?: string | null;
  open: boolean;
}

export interface PoolMiss {
  question_id: number;
  content: string;
  chapter: string;
  students: number;
  first_right: number;
}

export interface PracticeAnswerIn {
  question_id: number;
  choice_ids: number[];
}

export interface PracticeChapter {
  chapter: string;
  total: number;
  done: number;
  wrong: number;
}

export interface PracticeCourse {
  course_id: number;
  name: string;
  code: string;
  total: number;
  done: number;
  wrong: number;
  chapters: PracticeChapter[];
}

export interface PracticePool {
  chapters: PoolChapter[];
  students: number;
  answers: number;
  missed: PoolMiss[];
}

export interface PracticeQuestion {
  id: number;
  kind: "single" | "multiple" | "essay";
  chapter: string;
  content: string;
  images: string[];
  choices: AttemptChoice[];
}

export interface PracticeVerdict {
  right: boolean;
  correct_ids: number[];
  explanation: string;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  errors: FieldError[];
  request_id: string;
}

export interface ProfileUpdate {
  full_name?: string | null;
  student_code?: string | null;
}

export interface ProofOut {
  id: number;
  filename: string;
  media_type: string;
  size: number;
}

export interface QuestionFigures {
  total: number;
  kinds: number[];
  difficulties: number[];
  chapters: ChapterCount[];
}

export interface QuestionFlag {
  code: "negative" | "distractor" | "hard" | "easy" | "weak";
  text: string;
}

export interface QuestionIn {
  kind: "single" | "multiple" | "essay";
  chapter: string;
  difficulty: number;
  content: string;
  explanation: string;
  rubric: string;
  images: string[];
  choices: ChoiceIn[];
  practice: boolean | null;
}

export interface QuestionOut {
  id: number;
  course_id: number;
  kind: "single" | "multiple" | "essay";
  chapter: string;
  difficulty: number;
  content: string;
  explanation: string;
  rubric: string;
  images: string[];
  archived: boolean;
  practice: boolean;
  choices: ChoiceOut[];
  used_in_exams: number;
  regraded: number;
  updated_at: string;
}

export interface QuestionPoolIn {
  open: boolean;
}

export interface QuestionStat {
  question_id: number;
  position: number;
  kind: "single" | "multiple" | "essay";
  chapter: string;
  difficulty: number;
  content: string;
  images: string[];
  points: string;
  answered: number;
  blank: number;
  ease: number | null;
  discrimination: number | null;
  choices: ChoiceStat[];
  flags: QuestionFlag[];
}

export interface QuestionsIn {
  questions: QuestionIn[];
}

export interface QuickEntryRow {
  id: number;
  name: string;
  status: "waiting" | "working" | "submitted";
  released: boolean;
  answered: number;
  correct: number | null;
  score: string | null;
  joined_at: string;
  started_at: string | null;
  submitted_at: string | null;
  auto_submitted: boolean;
  leaves: number;
}

export interface QuickExtend {
  minutes: number;
}

export interface QuickKeyIn {
  question_id: number;
  answers?: number[];
  accepts?: string[];
}

export interface QuickPaper {
  name: string;
  title: string;
  host: string;
  deadline_at: string;
  server_time: string;
  questions: QuickPaperQuestion[];
  answers: SavedAnswer[];
}

export interface QuickPaperOption {
  id: number;
  text: string;
}

export interface QuickPaperQuestion {
  id: number;
  kind: "single" | "multiple" | "short";
  text: string;
  images: string[];
  options: QuickPaperOption[];
}

export interface QuickQuestion {
  id: number;
  kind: "single" | "multiple" | "short";
  text: string;
  images: string[];
  options: string[];
  answers: number[];
  accepts: string[];
  explanation: string;
}

export interface QuickQuestionIn {
  kind: "single" | "multiple" | "short";
  text: string;
  images?: string[];
  options?: string[];
  answers?: number[];
  accepts?: string[];
  explanation?: string;
}

export interface QuickQuestionStat {
  id: number;
  right: number;
  wrong: number;
  blank: number;
  picks: number[];
}

export interface QuickResult {
  name: string;
  title: string;
  submitted_at: string;
  auto_submitted: boolean;
  total: number;
  correct: number | null;
  score: string | null;
  details_visible: boolean;
  ended: boolean;
  show_result: "all" | "score" | "end";
  questions: QuickResultQuestion[];
}

export interface QuickResultQuestion {
  id: number;
  kind: "single" | "multiple" | "short";
  text: string;
  images: string[];
  options: QuickPaperOption[];
  choice_ids: number[];
  given: string;
  right: boolean;
  answers: number[];
  accepts: string[];
  explanation: string;
}

export interface QuickStats {
  submitted: number;
  average: string | null;
  highest: string | null;
  lowest: string | null;
  histogram: number[];
  questions: QuickQuestionStat[];
}

export interface QuickTestIn {
  title: string;
  mode?: "together" | "anytime";
  duration_minutes?: number;
  shuffle?: boolean;
  show_result?: "all" | "score" | "end";
  ends_at?: string | null;
  roster?: string[];
  questions?: QuickQuestionIn[];
}

export interface QuickTestOut {
  id: number;
  code: string;
  title: string;
  mode: "together" | "anytime";
  state: "draft" | "open" | "running" | "ended";
  duration_minutes: number;
  question_count: number;
  joined: number;
  submitted: number;
  average: string | null;
  created_at: string;
  started_at: string | null;
  ends_at: string | null;
  ended_at: string | null;
  shuffle: boolean;
  show_result: "all" | "score" | "end";
  roster: string[];
  questions: QuickQuestion[];
  server_time: string;
}

export interface QuickTestSummary {
  id: number;
  code: string;
  title: string;
  mode: "together" | "anytime";
  state: "draft" | "open" | "running" | "ended";
  duration_minutes: number;
  question_count: number;
  joined: number;
  submitted: number;
  average: string | null;
  created_at: string;
  started_at: string | null;
  ends_at: string | null;
  ended_at: string | null;
}

export interface ReadFileOut {
  text: string;
  pictures: number;
  formulas: number;
  unread: number;
}

export interface RecoveryCodes {
  codes: string[];
}

export interface RegisterOut {
  id: number;
  full_name: string;
  email: string;
  role: "teacher" | "student" | "tutor" | "admin";
  student_code: string;
  email_verified_at: string | null;
  needs_code: boolean;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  role?: "teacher" | "student" | "tutor";
  teacher_code?: string | null;
  student_code?: string | null;
}

export interface RejectIn {
  reason: string;
}

export interface ReopenIn {
  minutes: number;
  reason: string;
}

export interface ResetByLinkRequest {
  token: string;
  new_password: string;
}

export interface ResetLinkOut {
  link: string;
  expires_at: string;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  new_password: string;
}

export interface ResultQuestion {
  id: number;
  kind: "single" | "multiple" | "essay";
  content: string;
  images: string[];
  points: string;
  choices: ChoiceOut[] | null;
  choice_ids: number[];
  text: string;
  photos: AnswerPhotoOut[];
  earned: string | null;
  grade_status: "auto" | "waiting_ai" | "needs_review" | "reviewed";
  feedback: string;
  explanation: string | null;
  appeal: AppealBrief | null;
}

export interface ReviewAnswer {
  question_id: number;
  position: number;
  kind: "single" | "multiple" | "essay";
  content: string;
  images: string[];
  points: string;
  choices: ChoiceOut[];
  rubric: string;
  explanation: string;
  choice_ids: number[];
  text: string;
  photos: AnswerPhotoOut[];
  transcript: string;
  earned: string | null;
  grade_status: "auto" | "waiting_ai" | "needs_review" | "reviewed";
  feedback: string;
  ai_points: string | null;
  ai_feedback: string;
  ai_error: string;
  appeal: AppealBrief | null;
}

export interface ReviewQuestion {
  id: number;
  kind: "single" | "multiple" | "essay";
  content: string;
  images: string[];
  choices: ChoiceOut[];
  explanation: string;
}

export interface ReviewSet {
  assignment_id: number;
  title: string;
  class_name: string;
  course_name: string | null;
  closed_at: string;
  question_count: number;
}

export interface ReviewSetDetail {
  assignment_id: number;
  title: string;
  class_name: string;
  course_name: string | null;
  closed_at: string;
  question_count: number;
  questions: ReviewQuestion[];
}

export interface RoleIn {
  role: "teacher" | "student" | "tutor";
}

export interface RosterName {
  name: string;
  taken: boolean;
}

export interface RosterRow {
  student_id: number;
  full_name: string;
  student_code: string;
  email: string;
  status: "not_started" | "in_progress" | "submitted";
  attempt_id: number | null;
  started_at: string | null;
  deadline_at: string | null;
  submitted_at: string | null;
  extra_minutes: number;
  answered: number;
  total: number;
  score: string | null;
  score10: string | null;
  pending: number;
  event_count: number;
  last_event: "no_face" | "multi_face" | "phone" | "book" | "tab_hidden" | "fullscreen_exit" | "camera_off" | "paste" | "photo" | "new_device" | null;
}

export interface SampleDetail {
  slug: string;
  title: string;
  course: string;
  symbol: string;
  description: string;
  minutes: number;
  question_count: number;
  has_multiple: boolean;
  questions: SampleQuestion[];
}

export interface SampleQuestion {
  text: string;
  options: string[];
  answers: number[];
  explanation: string;
}

export interface SampleResultIn {
  quick?: boolean;
  picks: Record<string, number[]>;
}

export interface SampleResultOut {
  correct: number;
  total: number;
  score10: string;
  spread: number[];
  taken: number;
}

export interface SampleSummary {
  slug: string;
  title: string;
  course: string;
  symbol: string;
  description: string;
  minutes: number;
  question_count: number;
  has_multiple: boolean;
}

export interface SavedAnswer {
  question_id: number;
  choice_ids: number[];
  text: string;
}

export interface SecondFactorCode {
  code: string;
}

export interface SecondFactorOff {
  password: string;
  code?: string;
}

export interface SecondFactorSetup {
  secret: string;
  link: string;
}

export interface SecondFactorStatus {
  enabled: boolean;
  since: string | null;
  recovery_left: number;
}

export interface SessionOut {
  id: number;
  created_at: string;
  last_seen_at: string;
  user_agent: string;
  ip: string;
  current: boolean;
}

export interface SimilarPair {
  first: IntegrityPerson;
  second: IntegrityPerson;
  level: "strong" | "watch";
  shared: number;
  same: number;
  same_wrong: number;
  expected: number;
  adjusted: number;
  review: IntegrityVerdict | null;
}

export interface SiteInfo {
  teachers: number;
  students: number;
  classes: number;
  submissions: number;
  mail: boolean;
  contact: string;
  address: string;
}

export interface SystemStatus {
  teachers: number;
  students: number;
  tutors: number;
  locked: number;
  open_requests: number;
  online: number;
  working: number;
  waiting_ai: number;
  database_bytes: number | null;
  picture_bytes: number;
  mail: boolean;
  ai: boolean;
  public_address: boolean;
}

export interface TeacherCodeIn {
  code: string;
}

export interface TeacherRequestOut {
  id: number;
  status: "open" | "approved" | "rejected";
  workplace: string;
  note: string;
  created_at: string;
  decided_at: string | null;
  reason: string;
  proofs: ProofOut[];
}

export interface TeacherRequestRow {
  id: number;
  status: "open" | "approved" | "rejected";
  workplace: string;
  note: string;
  created_at: string;
  decided_at: string | null;
  reason: string;
  proofs: ProofOut[];
  user_id: number;
  full_name: string;
  email: string;
  registered_at: string;
  reviewer: string | null;
  earlier: number;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface UserResponse {
  id: number;
  full_name: string;
  email: string;
  role: "teacher" | "student" | "tutor" | "admin";
  student_code: string;
  email_verified_at: string | null;
}

export interface VerifyEmailIn {
  email: string;
  code: string;
  password: string;
}

export interface Page<Item> {
  items: Item[];
  total: number;
}
