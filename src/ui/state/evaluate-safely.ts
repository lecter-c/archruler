import { ZodError } from 'zod';
import { evaluateCompliance, type ComplianceReport, type EvaluateInput } from '../../engine';

export interface SafeEvaluation {
  report: ComplianceReport | null;
  error: string | null;
}

function formatZodError(err: ZodError): string {
  return err.issues
    .map((issue) => {
      const path = issue.path.map(String).join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('\n');
}

export function evaluateSafely(input: EvaluateInput): SafeEvaluation {
  try {
    return { report: evaluateCompliance(input), error: null };
  } catch (err) {
    if (err instanceof ZodError) return { report: null, error: formatZodError(err) };
    if (err instanceof Error) return { report: null, error: err.message };
    return { report: null, error: 'Bilinmeyen hesaplama hatası' };
  }
}
