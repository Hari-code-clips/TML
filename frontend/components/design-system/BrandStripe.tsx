import { cn } from "@/lib/cn";

interface BrandStripeProps {
  className?: string;
}

export default function BrandStripe({ className }: BrandStripeProps) {
  return (
    <span
      className={cn(
        "inline-block w-[2px] h-6 bg-tertiary rounded-sm",
        className,
      )}
      aria-hidden="true"
    />
  );
}
