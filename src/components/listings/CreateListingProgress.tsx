/**
 * Horizontal step indicator for the Create Listing wizard.
 * Completed + current steps render in coral; future steps stay subtle.
 * Purely visual — it exposes the step count to screen readers via
 * `aria-label` on the group.
 */

interface CreateListingProgressProps {
  currentStep: number;
  totalSteps: number;
}

export function CreateListingProgress({
  currentStep,
  totalSteps,
}: CreateListingProgressProps) {
  return (
    <div
      role="group"
      aria-label={`Create listing progress: step ${currentStep} of ${totalSteps}`}
      className="flex items-center"
    >
      {Array.from({ length: totalSteps }, (_, i) => {
        const step = i + 1;
        const reached = step <= currentStep;
        return (
          <div key={step} className="flex items-center">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                reached ? "bg-accent" : "bg-progress-inactive"
              }`}
            />
            {step < totalSteps && (
              <span
                aria-hidden="true"
                className={`h-px w-5 transition-colors ${
                  step < currentStep ? "bg-accent" : "bg-progress-inactive"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
