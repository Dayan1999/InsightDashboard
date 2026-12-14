'use client';

import React, { useState } from 'react';
import {
  Building,
  DoorOpen,
  Edit3,
  Globe,
  Plus,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import {
  addMasterOption,
  addRoom,
  createStaffUser,
  deleteMasterOption,
  deleteRoom,
  deleteUserProfile,
  type MasterOptionCollection,
  updateMasterOption,
  updateRoomDetails,
  updateUserProfile,
  updateUserRole,
} from '@/lib/firebase/operations';
import {
  type MasterOption,
  ROLE_LABELS,
  type RoomType,
  type UserRole,
} from '@/types/hotel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface SystemSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface MasterOptionManagerProps {
  collectionName: MasterOptionCollection;
  title: string;
  singularLabel: string;
  placeholder: string;
  items: MasterOption[];
  busy: boolean;
  onRunAction: (fn: () => Promise<void>) => void;
}

function MasterOptionManager({
  collectionName,
  title,
  singularLabel,
  placeholder,
  items,
  busy,
  onRunAction,
}: MasterOptionManagerProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(async () => {
                await addMasterOption(collectionName, newName);
                setNewName('');
              });
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={placeholder}
            />
            <Button type="submit" disabled={busy}>
              <Plus className="h-4 w-4" />
              Add {singularLabel}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{singularLabel} Name</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Active Toggle</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-slate-400">
                No {singularLabel.toLowerCase()} entries added yet. Use the input field above to add one.
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">
                  {editingId === item.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="h-8"
                      />
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          onRunAction(async () => {
                            await updateMasterOption(collectionName, item.id, {
                              name: editingName.trim(),
                            });
                            setEditingId(null);
                          })
                        }
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    item.name
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={item.isActive ? 'success' : 'secondary'}>
                    {item.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Switch
                    disabled={busy}
                    checked={item.isActive}
                    onCheckedChange={(checked) =>
                      onRunAction(() =>
                        updateMasterOption(collectionName, item.id, {
                          isActive: checked,
                        })
                      )
                    }
                  />
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingName(item.name);
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-rose-600"
                      disabled={busy}
                      onClick={() =>
                        onRunAction(() =>
                          deleteMasterOption(collectionName, item.id)
                        )
                      }
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function SystemSettingsDialog({
  open,
  onOpenChange,
}: SystemSettingsDialogProps) {
  const { user: currentUser, permissions } = useAuth();
  const {
    bookingSources,
    eventTypes,
    expenseCategories,
    rooms,
    users,
    venues,
  } = useHotelData();

  const [error, setError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Rooms state
  const [newRoomNum, setNewRoomNum] = useState('');
  const [newRoomType, setNewRoomType] = useState<RoomType>('Double');

  // Users state
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('front_office');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('front_office');

  if (!permissions.canAccessSystemSettings) return null;

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settings update failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] w-[96vw] max-w-5xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 bg-slate-50 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-blue-600" />
            System Admin Settings Panel
          </DialogTitle>
          <DialogDescription>
            Add and manage master venues, rooms, expense categories, event types, booking sources, and staff roles in Firestore.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Tabs defaultValue="venues">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="venues" className="gap-1.5">
                <Building className="h-3.5 w-3.5" />
                Venues ({venues.length})
              </TabsTrigger>
              <TabsTrigger value="rooms" className="gap-1.5">
                <DoorOpen className="h-3.5 w-3.5" />
                Rooms ({rooms.length})
              </TabsTrigger>
              <TabsTrigger value="expense_categories" className="gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                Expense Categories ({expenseCategories.length})
              </TabsTrigger>
              <TabsTrigger value="event_types" className="gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Event Types ({eventTypes.length})
              </TabsTrigger>
              <TabsTrigger value="booking_sources" className="gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                Booking Sources ({bookingSources.length})
              </TabsTrigger>
              <TabsTrigger value="users" className="gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Users &amp; Roles ({users.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="venues">
              <MasterOptionManager
                collectionName="venues"
                title="Add Event Hall or Outdoor Space"
                singularLabel="Venue"
                placeholder="Enter venue name"
                items={venues}
                busy={busy}
                onRunAction={runAction}
              />
            </TabsContent>

            <TabsContent value="rooms" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Add Master Hotel Room</CardTitle>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(async () => {
                        await addRoom(newRoomNum, newRoomType);
                        setNewRoomNum('');
                      });
                    }}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                  >
                    <Input
                      required
                      value={newRoomNum}
                      onChange={(e) => setNewRoomNum(e.target.value)}
                      placeholder="Enter room number"
                    />
                    <Select
                      value={newRoomType}
                      onChange={(e) => setNewRoomType(e.target.value as RoomType)}
                    >
                      <option value="Single">Single</option>
                      <option value="Double">Double</option>
                      <option value="Triple">Triple</option>
                      <option value="Family">Family</option>
                    </Select>
                    <Button type="submit" disabled={busy}>
                      <Plus className="h-4 w-4" />
                      Add Room
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room Number</TableHead>
                    <TableHead>Room Type</TableHead>
                    <TableHead>Current Status</TableHead>
                    <TableHead className="text-right">Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rooms.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-slate-400">
                        No rooms added yet. Use the form above to add hotel rooms.
                      </TableCell>
                    </TableRow>
                  ) : (
                    rooms.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <Input
                            defaultValue={r.roomNumber}
                            onBlur={(e) => {
                              const val = e.target.value.trim();
                              if (val && val !== r.roomNumber) {
                                runAction(() =>
                                  updateRoomDetails(r.id, { roomNumber: val })
                                );
                              }
                            }}
                            className="h-8 w-28"
                          />
                        </TableCell>
                        <TableCell>
                          <Select
                            value={r.roomType}
                            onChange={(e) =>
                              runAction(() =>
                                updateRoomDetails(r.id, {
                                  roomType: e.target.value as RoomType,
                                })
                              )
                            }
                            className="h-8 w-32"
                          >
                            <option value="Single">Single</option>
                            <option value="Double">Double</option>
                            <option value="Triple">Triple</option>
                            <option value="Family">Family</option>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{r.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-rose-600"
                            onClick={() => runAction(() => deleteRoom(r.id))}
                            aria-label={`Delete room ${r.roomNumber}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="expense_categories">
              <MasterOptionManager
                collectionName="expense_categories"
                title="Add Petty Cash Expense Category"
                singularLabel="Category"
                placeholder="Enter expense category"
                items={expenseCategories}
                busy={busy}
                onRunAction={runAction}
              />
            </TabsContent>

            <TabsContent value="event_types">
              <MasterOptionManager
                collectionName="event_types"
                title="Add Function / Event Type"
                singularLabel="Event Type"
                placeholder="Enter event type"
                items={eventTypes}
                busy={busy}
                onRunAction={runAction}
              />
            </TabsContent>

            <TabsContent value="booking_sources">
              <MasterOptionManager
                collectionName="booking_sources"
                title="Add Reservation Booking Source"
                singularLabel="Booking Source"
                placeholder="Enter booking source"
                items={bookingSources}
                busy={busy}
                onRunAction={runAction}
              />
            </TabsContent>

            <TabsContent value="users" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Create Staff User &amp; Assign Role</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {userSuccess && (
                    <Alert variant="success">
                      <AlertDescription>{userSuccess}</AlertDescription>
                    </Alert>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setUserSuccess(null);
                      runAction(async () => {
                        await createStaffUser({
                          name: newUserName.trim(),
                          email: newUserEmail.trim(),
                          password: newUserPassword,
                          role: newUserRole,
                        });
                        setUserSuccess(
                          `Created user "${newUserName.trim()}" (${ROLE_LABELS[newUserRole]}).`
                        );
                        setNewUserName('');
                        setNewUserEmail('');
                        setNewUserPassword('');
                      });
                    }}
                    className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <div className="space-y-1">
                      <Label>Full Name</Label>
                      <Input
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Enter full name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Email</Label>
                      <Input
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="Enter email address"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Password</Label>
                      <Input
                        type="password"
                        required
                        minLength={6}
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Min 6 characters"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Assigned Role</Label>
                      <Select
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                      >
                        {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Button type="submit" disabled={busy} className="sm:col-span-2 lg:col-span-4">
                      Create User &amp; Assign Role
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isSelf = currentUser?.uid === u.uid;
                    const isEditing = editingUserId === u.uid;
                    return (
                      <TableRow key={u.uid}>
                        <TableCell className="font-medium">
                          {isEditing ? (
                            <Input
                              value={editUserName}
                              onChange={(e) => setEditUserName(e.target.value)}
                              className="h-8"
                            />
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {isSelf && (
                                <Badge variant="secondary" className="text-[10px]">
                                  You
                                </Badge>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {isEditing ? (
                            <Input
                              type="email"
                              value={editUserEmail}
                              onChange={(e) => setEditUserEmail(e.target.value)}
                              className="h-8"
                            />
                          ) : (
                            u.email
                          )}
                        </TableCell>
                        <TableCell>
                          {isEditing ? (
                            <Select
                              value={editUserRole}
                              onChange={(e) =>
                                setEditUserRole(e.target.value as UserRole)
                              }
                              className="h-8 w-40"
                            >
                              {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                                <option key={role} value={role}>
                                  {ROLE_LABELS[role]}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <Select
                              value={u.role}
                              disabled={busy}
                              onChange={(e) =>
                                runAction(() =>
                                  updateUserRole(u.uid, e.target.value as UserRole)
                                )
                              }
                              className="h-8 w-40"
                            >
                              {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                                <option key={role} value={role}>
                                  {ROLE_LABELS[role]}
                                </option>
                              ))}
                            </Select>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                disabled={busy || !editUserName.trim() || !editUserEmail.trim()}
                                onClick={() =>
                                  runAction(async () => {
                                    await updateUserProfile(u.uid, {
                                      name: editUserName,
                                      email: editUserEmail,
                                      role: editUserRole,
                                    });
                                    setEditingUserId(null);
                                  })
                                }
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingUserId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                disabled={busy}
                                onClick={() => {
                                  setEditingUserId(u.uid);
                                  setEditUserName(u.name);
                                  setEditUserEmail(u.email);
                                  setEditUserRole(u.role);
                                }}
                                aria-label={`Edit ${u.name}`}
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-rose-600"
                                disabled={busy || isSelf}
                                title={
                                  isSelf
                                    ? 'You cannot delete your own active admin account'
                                    : `Delete ${u.name}`
                                }
                                onClick={() =>
                                  runAction(() => deleteUserProfile(u.uid))
                                }
                                aria-label={`Delete ${u.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
