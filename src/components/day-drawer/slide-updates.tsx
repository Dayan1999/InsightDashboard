'use client';

import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { createEmptyDailySummary } from '@/lib/summary-utils';
import {
  addDailyUpdate,
  deleteDailyUpdate,
  toggleDailyUpdateCompletion,
} from '@/lib/firebase/operations';
import { formatTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function SlideUpdates({ dateKey }: { dateKey: string }) {
  const { user, permissions } = useAuth();
  const { dailySummaries, updates } = useHotelData();
  const actor = { name: user?.name || 'Staff', email: user?.email };

  const summary = dailySummaries[dateKey] ?? createEmptyDailySummary(dateKey);
  const isUnapprovedForAudit =
    permissions.isReadOnlyAudit && summary.approvalStatus !== 'approved';
  const readOnly = !permissions.canMutateOperations;

  const [task, setTask] = useState('');
  const [action, setAction] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dayUpdates = useMemo(
    () => updates.filter((u) => u.date === dateKey),
    [updates, dateKey]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setError(null);
    setBusy(true);
    try {
      await addDailyUpdate(
        {
          date: dateKey,
          task: task.trim(),
          action: action.trim(),
          contactNumber: contactNumber.trim(),
        },
        actor
      );
      setTask('');
      setAction('');
      setContactNumber('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add update.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (id: string, nextCompleted: boolean) => {
    if (readOnly) return;
    setError(null);
    try {
      await toggleDailyUpdateCompletion(id, nextCompleted, actor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  return (
    <div className="space-y-5">
      {isUnapprovedForAudit && (
        <Alert variant="warning">
          <AlertDescription className="flex items-center gap-2">
            <Badge variant="warning">Unapproved</Badge>
            <span>Head Office Read-Only Audit View: Daily task updates.</span>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!readOnly && (
        <Card>
          <CardHeader>
            <CardTitle>Add Daily Operational Task</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleAdd}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1">
                <Label>Task</Label>
                <Input
                  required
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  placeholder="Enter task description"
                />
              </div>
              <div className="space-y-1">
                <Label>Action</Label>
                <Input
                  required
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  placeholder="Enter required action"
                />
              </div>
              <div className="space-y-1">
                <Label>Contact Number</Label>
                <Input
                  required
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Enter contact number"
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={busy} className="w-full">
                  <Plus className="h-4 w-4" />
                  Add Task
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Daily Updates Checklist ({dayUpdates.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Contact Number</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dayUpdates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-slate-400">
                    No tasks logged for {dateKey}.
                  </TableCell>
                </TableRow>
              ) : (
                dayUpdates.map((item) => (
                  <TableRow
                    key={item.id}
                    className={cn(item.isCompleted && 'bg-emerald-50/40')}
                  >
                    <TableCell>
                      <div
                        className={cn(
                          'font-medium',
                          item.isCompleted && 'line-through text-slate-400'
                        )}
                      >
                        {item.task}
                      </div>
                      <div className="mt-1 space-y-0.5 text-[11px]">
                        {isUnapprovedForAudit && (
                          <Badge variant="warning">Unapproved</Badge>
                        )}
                        <div className="text-slate-500">
                          Entered by{' '}
                          <span className="font-medium text-slate-700">
                            {item.createdBy || 'Staff'}
                          </span>
                          {item.createdByEmail ? ` (${item.createdByEmail})` : ''} •{' '}
                          {formatTimestamp(item.createdAt)}
                        </div>
                        {item.isCompleted && (
                          <div className="text-emerald-700">
                            Completed by{' '}
                            <span className="font-medium">
                              {item.completedBy || 'Staff'}
                            </span>
                            {item.completedByEmail ? ` (${item.completedByEmail})` : ''} •{' '}
                            {formatTimestamp(item.completedAt)}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell
                      className={cn(
                        item.isCompleted && 'line-through text-slate-400'
                      )}
                    >
                      {item.action}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'whitespace-nowrap font-mono text-xs',
                        item.isCompleted && 'line-through text-slate-400'
                      )}
                    >
                      {item.contactNumber}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant={item.isCompleted ? 'default' : 'outline'}
                          disabled={readOnly}
                          onClick={() => handleToggle(item.id, !item.isCompleted)}
                          className={cn(
                            'h-8 px-2.5',
                            item.isCompleted &&
                              'bg-emerald-600 text-white hover:bg-emerald-700'
                          )}
                          aria-label={
                            item.isCompleted
                              ? 'Mark task incomplete'
                              : 'Mark task complete'
                          }
                        >
                          <Check className="h-4 w-4" />
                          <span className="hidden sm:inline">
                            {item.isCompleted ? 'Done' : 'Complete'}
                          </span>
                        </Button>
                        {permissions.canDeleteFinancialOrOps && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-rose-600"
                            onClick={() => deleteDailyUpdate(item.id)}
                            aria-label="Delete update"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
