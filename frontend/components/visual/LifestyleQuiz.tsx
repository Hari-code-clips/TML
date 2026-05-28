"use client";

/**
 * LifestyleQuiz — quiz card for Lifestyle Match agent in asking mode.
 * Visual hint: "lifestyle_quiz"
 */

interface LifestyleQuizProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

const PROGRESS_QUESTIONS = [
  "How far is your daily commute?",
  "How many people travel in your car?",
  "What type of parking do you have?",
  "What do you use the car for most?",
  "What is your rough budget?",
];

export default function LifestyleQuiz({ data, onSendTurn }: LifestyleQuizProps) {
  const nextQuestion = (data.next_question as string) ?? "";
  const quizState = (data.quiz_state as string) ?? "asking";
  const profile = data.profile_summary as Record<string, unknown> | undefined;

  const answeredCount = profile ? Object.keys(profile).length : 0;
  const totalQuestions = PROGRESS_QUESTIONS.length;

  const quickOptions = getQuickOptions(nextQuestion);

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
      {/* Progress */}
      <div>
        <div className="flex justify-between text-xs text-on-surface-variant mb-2">
          <span className="font-mono uppercase tracking-wider">Lifestyle Profile</span>
          <span>{answeredCount}/{totalQuestions}</span>
        </div>
        <div className="h-1.5 bg-outline-variant rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${(answeredCount / totalQuestions) * 100}%` }}
          />
        </div>
      </div>

      {/* Current question */}
      {nextQuestion && (
        <div>
          <p className="text-on-surface font-medium text-sm leading-relaxed">{nextQuestion}</p>

          {quickOptions.length > 0 && onSendTurn && (
            <div className="flex flex-wrap gap-2 mt-3">
              {quickOptions.map((opt) => (
                <button
                  key={opt}
                  onClick={() => onSendTurn(opt)}
                  className="text-xs border border-outline-variant rounded-full px-3 py-1.5 text-on-surface hover:border-primary hover:text-primary transition-colors"
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function getQuickOptions(question: string): string[] {
  const q = question.toLowerCase();
  if (q.includes("commute") || q.includes("km")) {
    return ["Under 20 km", "20-40 km", "40-60 km", "Over 60 km"];
  }
  if (q.includes("people") || q.includes("many")) {
    return ["Just me", "2 people", "3-4 people", "5+ people"];
  }
  if (q.includes("parking")) {
    return ["Open plot", "Covered stilt", "Multi-level basement"];
  }
  if (q.includes("use") || q.includes("most")) {
    return ["City commuting", "Highway trips", "Family outings", "Adventure"];
  }
  if (q.includes("budget")) {
    return ["Under 8 lakhs", "8-12 lakhs", "12-18 lakhs", "18-25 lakhs", "25+ lakhs"];
  }
  return [];
}
