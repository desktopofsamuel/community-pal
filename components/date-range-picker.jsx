import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { cn } from "@/lib/utils.js";
import { Button } from "@/components/ui/button.jsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.jsx";

function formatRange(from, to) {
  if (!from && !to) return "All time";
  if (!from) return "Pick dates";
  if (!to) return format(from, "MMM d, yyyy") + " – …";
  if (from.getTime() === to.getTime()) return format(from, "MMM d, yyyy");
  return format(from, "MMM d, yyyy") + " – " + format(to, "MMM d, yyyy");
}

export function DateRangePicker({
  value,
  onChange,
  minDate,
  maxDate,
  className,
}) {
  const from = value?.from;
  const to = value?.to;

  return (
    <div className={cn("min-w-0 w-full", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            id="date-range"
            variant="outline"
            className={cn(
              "w-full min-w-0 max-w-full justify-start text-left font-normal border-border bg-card text-foreground hover:bg-accent/30"
            )}
          >
            <CalendarIcon className="mr-2 shrink-0 opacity-70" />
            <span className="truncate">{formatRange(from, to)}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto border-border bg-popover p-0" align="start">
          <div className="date-range-picker p-3">
            <DayPicker
              mode="range"
              defaultMonth={from ?? minDate ?? undefined}
              startMonth={minDate}
              endMonth={maxDate}
              disabled={minDate && maxDate ? { before: minDate, after: maxDate } : undefined}
              selected={value}
              onSelect={onChange}
              numberOfMonths={2}
            />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
