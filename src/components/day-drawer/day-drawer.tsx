'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { formatReadableDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ROLE_LABELS } from '@/types/hotel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SlideFinance } from '@/components/day-drawer/slide-finance';
import { SlideFunctions } from '@/components/day-drawer/slide-functions';
import { SlideRooms } from '@/components/day-drawer/slide-rooms';
import { SlideSummary } from '@/components/day-drawer/slide-summary';
import { SlideUpdates } from '@/components/day-drawer/slide-updates';

interface DayDrawerProps {
  selectedDate: string | null;
  onClose: () => void;
}

const SLIDES = [
  { id: 0, label: '1. Summary' },
  { id: 1, label: '2. Finance' },
  { id: 2, label: '3. Rooms' },
  { id: 3, label: '4. Functions' },
  { id: 4, label: '5. Updates' },
] as const;

export function DayDrawer({ selectedDate, onClose }: DayDrawerProps) {
  const { user } = useAuth();
  const [slideIndex, setSlideIndex] = useState(0);

  // Reset to Slide 1 (Day Summary) whenever a new date is opened
  useEffect(() => {
    if (selectedDate) {
      setSlideIndex(0);
    }
  }, [selectedDate]);

  // Keyboard arrow navigation when focus is not inside an editable field
  useEffect(() => {
    if (!selectedDate) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'ArrowRight') {
        setSlideIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDate]);

  if (!selectedDate) return null;

  return (
    <Dialog open={Boolean(selectedDate)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[94vh] w-[97vw] max-w-6xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 bg-slate-50/90 pr-12">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <DialogTitle className="flex flex-wrap items-center gap-2 text-slate-900">
                <span>{formatReadableDate(selectedDate)}</span>
                <Badge variant="outline" className="font-mono text-xs">
                  {selectedDate}
                </Badge>
                {user && (
                  <Badge variant="secondary" className="text-xs">
                    {ROLE_LABELS[user.role]}
                  </Badge>
                )}
              </DialogTitle>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                disabled={slideIndex === 0}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <span className="text-xs font-medium text-slate-500">
                {slideIndex + 1} / {SLIDES.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSlideIndex((i) => Math.min(SLIDES.length - 1, i + 1))}
                disabled={slideIndex === SLIDES.length - 1}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Clickable Top Slide Pills */}
          <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-1">
            {SLIDES.map((slide, idx) => (
              <React.Fragment key={slide.id}>
                <button
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-all',
                    slideIndex === idx
                      ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  )}
                >
                  {slide.label}
                </button>
                {idx < SLIDES.length - 1 && (
                  <span className="text-xs text-slate-400">→</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </DialogHeader>

        {/* Slide Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {slideIndex === 0 && <SlideSummary dateKey={selectedDate} />}
          {slideIndex === 1 && <SlideFinance dateKey={selectedDate} />}
          {slideIndex === 2 && <SlideRooms dateKey={selectedDate} />}
          {slideIndex === 3 && <SlideFunctions dateKey={selectedDate} />}
          {slideIndex === 4 && <SlideUpdates dateKey={selectedDate} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
