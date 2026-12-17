'use client';

import { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface DarkDatePickerProps {
  value?: string;
  onChange: (dateStr: string) => void;
  buttonClassName?: string;
  iconSize?: number;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function parseInitialDate(val?: string): Date {
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    const [y, m, d] = val.trim().split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date();
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function DarkDatePicker({
  value,
  onChange,
  buttonClassName = 'p-2 text-[#48ABBF] hover:text-white hover:bg-[#48ABBF]/15 rounded-xl transition-colors',
  iconSize = 20,
}: DarkDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState<Date>(() => parseInitialDate(value));
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setViewDate(parseInitialDate(value));
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, value]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  // Monday-first offset (0 = Mon ... 6 = Sun)
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const todayStr = formatYMD(new Date());
  const selectedStr = value && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? value.trim() : '';

  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div
      ref={containerRef}
      className="relative"
      draggable={false}
      onDragStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={buttonClassName}
        title="Pick Date"
      >
        <Calendar size={iconSize} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-[#0B2239] border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-4 z-[9999] backdrop-blur-xl select-none">
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/80 hover:text-white transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-bold text-white tracking-wide">
              {MONTHS[month]} {year}
            </span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/80 hover:text-white transition-colors"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {DAYS.map((d) => (
              <span key={d} className="text-[11px] font-bold text-[#48ABBF]/80 uppercase">
                {d}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((day, i) => {
              if (!day) return <div key={`empty-${i}`} className="h-8" />;
              const cellStr = formatYMD(new Date(year, month, day));
              const isSelected = cellStr === selectedStr;
              const isToday = cellStr === todayStr;
              return (
                <button
                  key={cellStr}
                  type="button"
                  onClick={() => {
                    onChange(cellStr);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-[#48ABBF] text-[#051C30] font-bold shadow-md'
                      : isToday
                      ? 'border border-[#48ABBF]/60 text-[#48ABBF] hover:bg-[#48ABBF]/20'
                      : 'text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="text-xs font-semibold text-white/50 hover:text-red-400 transition-colors px-2 py-1"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(todayStr);
                setOpen(false);
              }}
              className="text-xs font-bold text-[#48ABBF] hover:text-white transition-colors px-2 py-1"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

