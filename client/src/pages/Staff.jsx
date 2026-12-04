import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock, CalendarDays, CheckCircle2, ClipboardList, Clock3, Pencil, Plus,
  RefreshCw, Stethoscope, Trash2, UserCog, UserPlus, Users, XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { DAYS, ROLES, SHIFT_TYPES } from '../lib/constants';
import { dateInputDaysAgo, formatDate, formatTime, fullName, roleLabel, titleCase, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, SearchInput,
  Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';

const emptyUser = {
  first_name: '', last_name: '', email: '', password: '', role: 'nurse', phone: '', gender: '',
  date_of_birth: '', address: '', department_id: '', specialization: '', license_number: '',
  joined_at: '', is_active: true,
};
const emptyAttendance = { user_id: '', attendance_date: todayInput(), check_in: '08:00', check_out: '16:00', status: 'present', notes: '' };
const emptyShift = { user_id: '', shift_date: todayInput(), shift_type: 'morning', start_time: '08:00', end_time: '16:00', ward_id: '', status: 'scheduled', notes: '' };
const emptySchedule = { doctor_id: '', day_of_week: 1, start_time: '09:00', end_time: '13:00', slot_minutes: 30, max_patients: 20, room_no: '', is_active: true };

export default function Staff() {
  const [tab, setTab] = useState('directory');
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('all');
  const [userStatus, setUserStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [wards, setWards] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [attendanceDate, setAttendanceDate] = useState(todayInput());
  const [shifts, setShifts] = useState([]);
  const [shiftFrom, setShiftFrom] = useState(dateInputDaysAgo(6));
  const [shiftTo, setShiftTo] = useState(todayInput());
  const [schedules, setSchedules] = useState([]);
  const [scheduleDoctor, setScheduleDoctor] = useState('');
  const [userModal, setUserModal] = useState(null);
  const [userForm, setUserForm] = useState(emptyUser);
  const [attendanceModal, setAttendanceModal] = useState(false);
  const [attendanceForm, setAttendanceForm] = useState(emptyAttendance);
  const [shiftModal, setShiftModal] = useState(null);
  const [shiftForm, setShiftForm] = useState(emptyShift);
  const [scheduleModal, setScheduleModal] = useState(null);
  const [scheduleForm, setScheduleForm] = useState(emptySchedule);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { can, user: currentUser } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { setPage(1); }, [debounced, role, userStatus]);

  useEffect(() => {
    const q = searchParams.get('search');
    const tabQ = searchParams.get('tab');
    if (tabQ) setTab(tabQ);
    if (q) { setSearch(q); setDebounced(q); }
    if (q || tabQ) {
      const next = new URLSearchParams(searchParams); next.delete('search'); next.delete('tab'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    Promise.all([
      api.get('/departments'),
      api.get('/staff/doctors'),
      api.get('/wards'),
    ]).then(([departmentResponse, doctorResponse, wardResponse]) => {
      setDepartments(departmentResponse.data.data);
      setDoctors(doctorResponse.data.data);
      setWards(wardResponse.data.data);
    }).catch(() => {});
  }, []);

  function loadUsers() {
    setLoading(true);
    api.get('/staff/users', { params: { page, limit: 12, search: debounced, role, status: userStatus } })
      .then((response) => { setUsers(response.data.data); setPagination(response.data.pagination); })
      .catch((error) => toast.error(apiError(error, 'Unable to load team directory')))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadUsers(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, debounced, role, userStatus]);

  function loadAttendance() {
    api.get('/staff/attendance', { params: { date: attendanceDate } })
      .then((response) => setAttendance(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load attendance')));
  }

  function loadShifts() {
    api.get('/staff/shifts', { params: { from: shiftFrom, to: shiftTo } })
      .then((response) => setShifts(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load shift roster')));
  }

  function loadSchedules() {
    api.get('/staff/schedules', { params: { doctorId: scheduleDoctor || undefined } })
      .then((response) => setSchedules(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load schedules')));
  }

  useEffect(() => { if (tab === 'attendance') loadAttendance(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab, attendanceDate]);
  useEffect(() => { if (tab === 'shifts') loadShifts(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab, shiftFrom, shiftTo]);
  useEffect(() => { if (tab === 'schedules') loadSchedules(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab, scheduleDoctor]);

  function openUser(member) {
    setUserModal({ mode: member ? 'edit' : 'create', id: member?.id });
    setUserForm(member ? {
      ...emptyUser,
      ...Object.fromEntries(Object.keys(emptyUser).map((key) => [key, member[key] ?? emptyUser[key]])),
      password: '',
      department_id: member.department_id ? String(member.department_id) : '',
      date_of_birth: member.date_of_birth ? String(member.date_of_birth).slice(0, 10) : '',
      joined_at: member.joined_at ? String(member.joined_at).slice(0, 10) : '',
      gender: member.gender || '',
    } : emptyUser);
  }

  async function saveUser(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...userForm,
        phone: userForm.phone || null,
        gender: userForm.gender || null,
        date_of_birth: userForm.date_of_birth || null,
        address: userForm.address || null,
        department_id: userForm.department_id ? Number(userForm.department_id) : null,
        specialization: userForm.specialization || null,
        license_number: userForm.license_number || null,
        joined_at: userForm.joined_at || null,
      };
      if (!payload.password) delete payload.password;
      if (userModal.mode === 'edit') await api.put(`/staff/users/${userModal.id}`, payload);
      else await api.post('/staff/users', payload);
      toast.success(userModal.mode === 'edit' ? 'Team member updated' : 'Team member added');
      setUserModal(null);
      loadUsers();
      api.get('/staff/doctors').then((response) => setDoctors(response.data.data)).catch(() => {});
    } catch (error) {
      toast.error(apiError(error, 'Unable to save team member'));
    } finally {
      setSaving(false);
    }
  }

  async function saveAttendance(event) {
    event.preventDefault();
    if (!attendanceForm.user_id) { toast.error('Select a team member'); return; }
    setSaving(true);
    try {
      await api.post('/staff/attendance', {
        user_id: Number(attendanceForm.user_id),
        attendance_date: attendanceForm.attendance_date,
        check_in: attendanceForm.check_in || null,
        check_out: attendanceForm.check_out || null,
        status: attendanceForm.status,
        notes: attendanceForm.notes || null,
      });
      toast.success('Attendance saved');
      setAttendanceModal(false);
      loadAttendance();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save attendance'));
    } finally {
      setSaving(false);
    }
  }

  function openShift(shift) {
    setShiftModal({ mode: shift ? 'edit' : 'create', id: shift?.id });
    setShiftForm(shift ? {
      user_id: String(shift.user_id),
      shift_date: shift.shift_date ? String(shift.shift_date).slice(0, 10) : todayInput(),
      shift_type: shift.shift_type,
      start_time: String(shift.start_time).slice(0, 5),
      end_time: String(shift.end_time).slice(0, 5),
      ward_id: shift.ward_id ? String(shift.ward_id) : '',
      status: shift.status || 'scheduled',
      notes: shift.notes || '',
    } : emptyShift);
  }

  async function saveShift(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...shiftForm,
        user_id: Number(shiftForm.user_id),
        ward_id: shiftForm.ward_id ? Number(shiftForm.ward_id) : null,
        notes: shiftForm.notes || null,
      };
      if (shiftModal.mode === 'edit') await api.put(`/staff/shifts/${shiftModal.id}`, payload);
      else await api.post('/staff/shifts', payload);
      toast.success(shiftModal.mode === 'edit' ? 'Shift updated' : 'Shift added to roster');
      setShiftModal(null);
      loadShifts();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save shift'));
    } finally {
      setSaving(false);
    }
  }

  function openSchedule(schedule) {
    setScheduleModal({ mode: schedule ? 'edit' : 'create', id: schedule?.id });
    setScheduleForm(schedule ? {
      doctor_id: String(schedule.doctor_id),
      day_of_week: schedule.day_of_week,
      start_time: String(schedule.start_time).slice(0, 5),
      end_time: String(schedule.end_time).slice(0, 5),
      slot_minutes: schedule.slot_minutes,
      max_patients: schedule.max_patients,
      room_no: schedule.room_no || '',
      is_active: schedule.is_active,
    } : { ...emptySchedule, doctor_id: scheduleDoctor ? String(scheduleDoctor) : (doctors[0] ? String(doctors[0].id) : '') });
  }

  async function saveSchedule(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...scheduleForm,
        doctor_id: Number(scheduleForm.doctor_id),
        day_of_week: Number(scheduleForm.day_of_week),
        slot_minutes: Number(scheduleForm.slot_minutes),
        max_patients: Number(scheduleForm.max_patients),
        room_no: scheduleForm.room_no || null,
      };
      if (scheduleModal.mode === 'edit') await api.put(`/staff/schedules/${scheduleModal.id}`, payload);
      else await api.post('/staff/schedules', payload);
      toast.success(scheduleModal.mode === 'edit' ? 'Schedule updated' : 'Schedule added');
      setScheduleModal(null);
      loadSchedules();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save schedule'));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.delete(confirm.url);
      toast.success(confirm.message);
      setConfirm(null);
      if (confirm.type === 'shift') loadShifts();
      if (confirm.type === 'schedule') loadSchedules();
      if (confirm.type === 'user') loadUsers();
    } catch (error) {
      toast.error(apiError(error, 'Unable to complete action'));
    } finally {
      setDeleting(false);
    }
  }

  const activeStaff = useMemo(() => users.filter((member) => member.is_active).length, [users]);
  const presentToday = useMemo(() => attendance.filter((entry) => entry.status === 'present').length, [attendance]);
  const todaysShifts = useMemo(() => shifts.filter((shift) => String(shift.shift_date).slice(0, 10) === todayInput()).length, [shifts]);

  const directoryColumns = [
    {
      key: 'name', label: 'Team member',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar first={row.first_name} last={row.last_name} size="sm" tone={row.role === 'doctor' ? 'sky' : row.role === 'nurse' ? 'rose' : 'brand'} />
          <div>
            <p className="font-bold text-slate-800">{fullName(row)}</p>
            <p className="mono text-[10px] text-slate-400">{row.employee_id} - {row.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (row) => <Badge tone={row.role === 'admin' ? 'violet' : row.role === 'doctor' ? 'blue' : 'slate'}>{roleLabel(row.role)}</Badge> },
    { key: 'department_name', label: 'Department', render: (row) => <div><p className="text-xs font-semibold text-slate-600">{row.department_name || 'Unassigned'}</p>{row.specialization ? <p className="text-[10px] text-slate-400">{row.specialization}</p> : null}</div> },
    { key: 'phone', label: 'Phone', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.phone || ' - '}</span> },
    { key: 'joined_at', label: 'Joined', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.joined_at)}</span> },
    { key: 'is_active', label: 'Status', render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'} dot /> },
    {
      key: 'actions', label: '', align: 'right', render: (row) => (
        <div className="flex justify-end gap-1">
          {can('staff', 'edit') ? <button type="button" title="Edit member" onClick={() => openUser(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button> : null}
          {can('staff', 'delete') && row.is_active && row.id !== currentUser?.id ? (
            <button type="button" title="Deactivate member" onClick={() => setConfirm({ url: `/staff/users/${row.id}`, message: 'Team member deactivated', type: 'user', title: 'Deactivate team member?', description: `${fullName(row)} will lose access immediately.` })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><XCircle className="h-4 w-4" /></button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="People operations"
        title="Doctors & staff"
        description="Manage the care team, daily attendance, ward rosters and the doctor schedules that power appointment slots."
        actions={can('staff', 'create') ? <Button variant="dark" icon={UserPlus} onClick={() => openUser(null)}>Add team member</Button> : null}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Team size" value={pagination?.total ?? ' - '} icon={Users} tone="teal" footer={<span className="text-slate-400">{activeStaff} active on this page</span>} />
        <StatCard label="Doctors" value={doctors.length} icon={Stethoscope} tone="sky" footer={<span className="text-slate-400">available for scheduling</span>} />
        <StatCard label="Present today" value={presentToday} icon={CheckCircle2} tone="teal" footer={<span className="text-slate-400">{formatDate(attendanceDate)}</span>} />
        <StatCard label="Shifts today" value={todaysShifts} icon={CalendarClock} tone="amber" footer={<span className="text-slate-400">in the selected roster window</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={[
            { value: 'directory', label: 'Team directory' },
            { value: 'attendance', label: 'Attendance', count: attendance.length },
            { value: 'shifts', label: 'Shift roster', count: shifts.length },
            { value: 'schedules', label: 'Doctor schedules', count: schedules.length },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'directory' ? (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder="Search name, email or employee ID…" className="w-full sm:w-64" />
              <Select value={role} onChange={(event) => setRole(event.target.value)} className="h-10 w-[150px] text-xs">
                <option value="all">All roles</option>
                {ROLES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
              <Select value={userStatus} onChange={(event) => setUserStatus(event.target.value)} className="h-10 w-[125px] text-xs">
                <option value="all">All status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </>
          ) : null}
          {tab === 'attendance' ? (
            <>
              <Input type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className="h-10 w-[160px]" />
              {can('staff', 'edit') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setAttendanceForm({ ...emptyAttendance, attendance_date: attendanceDate }); setAttendanceModal(true); }}>Record attendance</Button> : null}
              <Button size="sm" variant="outline" icon={RefreshCw} onClick={loadAttendance}>Refresh</Button>
            </>
          ) : null}
          {tab === 'shifts' ? (
            <>
              <Input type="date" value={shiftFrom} onChange={(event) => setShiftFrom(event.target.value)} className="h-10 w-[150px]" />
              <Input type="date" value={shiftTo} onChange={(event) => setShiftTo(event.target.value)} className="h-10 w-[150px]" />
              {can('staff', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setShiftForm({ ...emptyShift, shift_date: todayInput() }); setShiftModal({ mode: 'create' }); }}>Add shift</Button> : null}
            </>
          ) : null}
          {tab === 'schedules' ? (
            <>
              <Select value={scheduleDoctor} onChange={(event) => setScheduleDoctor(event.target.value)} className="h-10 w-[200px] text-xs">
                <option value="">All doctors</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
              </Select>
              {can('staff', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openSchedule(null)}>Add schedule</Button> : null}
            </>
          ) : null}
        </div>
      </div>

      {tab === 'directory' ? (
        <DataTable
          columns={directoryColumns}
          rows={users}
          loading={loading}
          footer={<Pagination pagination={pagination} page={page} onPage={setPage} />}
          empty={{ title: 'No team members match', description: 'Adjust the role or search filter, or add a new team member.', action: can('staff', 'create') ? <Button size="sm" variant="dark" icon={UserPlus} onClick={() => openUser(null)}>Add team member</Button> : null }}
        />
      ) : null}

      {tab === 'attendance' ? (
        <DataTable
          rows={attendance}
          columns={[
            { key: 'user_name', label: 'Team member', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.user_name?.split(' ')[0]} last={row.user_name?.split(' ')[1]} size="xs" /><div><p className="font-bold text-slate-800">{row.user_name}</p><p className="mono text-[10px] text-slate-400">{row.employee_id} - {roleLabel(row.role)}</p></div></div> },
            { key: 'attendance_date', label: 'Date', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.attendance_date)}</span> },
            { key: 'check_in', label: 'Check in', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.check_in ? formatTime(row.check_in) : ' - '}</span> },
            { key: 'check_out', label: 'Check out', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.check_out ? formatTime(row.check_out) : ' - '}</span> },
            { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
            { key: 'notes', label: 'Notes', render: (row) => <span className="block max-w-[220px] truncate text-xs text-slate-500">{row.notes || ' - '}</span> },
          ]}
          empty={{ title: 'No attendance recorded', description: `No attendance has been captured for ${formatDate(attendanceDate)}.`, action: can('staff', 'edit') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setAttendanceForm({ ...emptyAttendance, attendance_date: attendanceDate }); setAttendanceModal(true); }}>Record attendance</Button> : null }}
        />
      ) : null}

      {tab === 'shifts' ? (
        <DataTable
          rows={shifts}
          columns={[
            { key: 'shift_date', label: 'Date', render: (row) => <span className="text-xs font-bold text-slate-700">{formatDate(row.shift_date)}</span> },
            { key: 'user_name', label: 'Team member', render: (row) => <div><p className="font-bold text-slate-800">{row.user_name}</p><p className="mono text-[10px] text-slate-400">{row.employee_id} - {roleLabel(row.role)}</p></div> },
            { key: 'shift_type', label: 'Shift', render: (row) => <Badge tone={row.shift_type === 'night' ? 'violet' : row.shift_type === 'evening' ? 'amber' : 'blue'}>{titleCase(row.shift_type)}</Badge> },
            { key: 'window', label: 'Hours', render: (row) => <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600"><Clock3 className="h-3 w-3 text-slate-400" /> {formatTime(row.start_time)}  -  {formatTime(row.end_time)}</span> },
            { key: 'ward_name', label: 'Ward', render: (row) => <span className="text-xs text-slate-500">{row.ward_name || ' - '}</span> },
            { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('staff', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openShift(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  {can('staff', 'delete') ? <button type="button" onClick={() => setConfirm({ url: `/staff/shifts/${row.id}`, message: 'Shift removed', type: 'shift', title: 'Remove shift?', description: `${row.user_name} - ${formatDate(row.shift_date)}` })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No shifts in this window', description: 'Adjust the date range or add a shift to the roster.', action: can('staff', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setShiftForm({ ...emptyShift, shift_date: todayInput() }); setShiftModal({ mode: 'create' }); }}>Add shift</Button> : null }}
        />
      ) : null}

      {tab === 'schedules' ? (
        <DataTable
          rows={schedules}
          columns={[
            { key: 'doctor_name', label: 'Doctor', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.doctor_name?.split(' ')[0]} last={row.doctor_name?.split(' ')[1]} size="xs" tone="sky" /><p className="font-bold text-slate-800">Dr. {row.doctor_name}</p></div> },
            { key: 'day_of_week', label: 'Day', render: (row) => <span className="text-xs font-bold text-slate-700">{DAYS[row.day_of_week]}</span> },
            { key: 'window', label: 'Hours', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatTime(row.start_time)}  -  {formatTime(row.end_time)}</span> },
            { key: 'slot_minutes', label: 'Slot', render: (row) => <Badge tone="slate">{row.slot_minutes} min</Badge> },
            { key: 'max_patients', label: 'Capacity', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.max_patients} patients</span> },
            { key: 'room_no', label: 'Room', render: (row) => <span className="text-xs text-slate-500">{row.room_no || ' - '}</span> },
            { key: 'is_active', label: 'Status', render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'} /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('staff', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openSchedule(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  {can('staff', 'delete') ? <button type="button" onClick={() => setConfirm({ url: `/staff/schedules/${row.id}`, message: 'Schedule deleted', type: 'schedule', title: 'Delete this schedule?', description: `Dr. ${row.doctor_name} - ${DAYS[row.day_of_week]}` })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No doctor schedules', description: 'Publish a schedule so appointments can be booked into slots.', action: can('staff', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openSchedule(null)}>Add schedule</Button> : null }}
        />
      ) : null}

      <Modal
        open={Boolean(userModal)}
        onClose={() => setUserModal(null)}
        title={userModal?.mode === 'edit' ? 'Edit team member' : 'Add team member'}
        description="Accounts are protected with role-based access and an auto-generated employee ID."
        size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setUserModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveUser}>{userModal?.mode === 'edit' ? 'Save changes' : 'Create account'}</Button></div>}
      >
        <form onSubmit={saveUser} className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" required><Input value={userForm.first_name} onChange={(event) => setUserForm((current) => ({ ...current, first_name: event.target.value }))} required /></Field>
          <Field label="Last name" required><Input value={userForm.last_name} onChange={(event) => setUserForm((current) => ({ ...current, last_name: event.target.value }))} required /></Field>
          <Field label="Email" required><Input type="email" value={userForm.email} onChange={(event) => setUserForm((current) => ({ ...current, email: event.target.value }))} required /></Field>
          <Field label={userModal?.mode === 'edit' ? 'New password (optional)' : 'Temporary password'} required={userModal?.mode !== 'edit'} hint="At least 8 characters.">
            <Input type="password" value={userForm.password} onChange={(event) => setUserForm((current) => ({ ...current, password: event.target.value }))} placeholder={userModal?.mode === 'edit' ? 'Leave blank to keep current' : 'Minimum 8 characters'} required={userModal?.mode !== 'edit'} />
          </Field>
          <Field label="Role" required>
            <Select value={userForm.role} onChange={(event) => setUserForm((current) => ({ ...current, role: event.target.value }))}>
              {ROLES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="Department">
            <Select value={userForm.department_id} onChange={(event) => setUserForm((current) => ({ ...current, department_id: event.target.value }))}>
              <option value="">Unassigned</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </Select>
          </Field>
          <Field label="Phone"><Input value={userForm.phone} onChange={(event) => setUserForm((current) => ({ ...current, phone: event.target.value }))} /></Field>
          <Field label="Gender">
            <Select value={userForm.gender} onChange={(event) => setUserForm((current) => ({ ...current, gender: event.target.value }))}>
              <option value="">Not specified</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Date of birth"><Input type="date" value={userForm.date_of_birth} onChange={(event) => setUserForm((current) => ({ ...current, date_of_birth: event.target.value }))} /></Field>
          <Field label="Joined on"><Input type="date" value={userForm.joined_at} onChange={(event) => setUserForm((current) => ({ ...current, joined_at: event.target.value }))} /></Field>
          <Field label="Specialization"><Input value={userForm.specialization} onChange={(event) => setUserForm((current) => ({ ...current, specialization: event.target.value }))} placeholder="Cardiology, paediatrics…" /></Field>
          <Field label="License number"><Input value={userForm.license_number} onChange={(event) => setUserForm((current) => ({ ...current, license_number: event.target.value }))} /></Field>
          <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={userForm.address} onChange={(event) => setUserForm((current) => ({ ...current, address: event.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2"><input type="checkbox" checked={userForm.is_active} onChange={(event) => setUserForm((current) => ({ ...current, is_active: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Account is active</label>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={attendanceModal}
        onClose={() => setAttendanceModal(false)}
        title="Record attendance"
        description="Attendance is unique per team member per day  -  recording again updates the entry."
        size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setAttendanceModal(false)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveAttendance}>Save attendance</Button></div>}
      >
        <form onSubmit={saveAttendance} className="grid gap-4 sm:grid-cols-2">
          <Field label="Team member" required className="sm:col-span-2">
            <Select value={attendanceForm.user_id} onChange={(event) => setAttendanceForm((current) => ({ ...current, user_id: event.target.value }))}>
              <option value="">Select a team member…</option>
              {users.map((member) => <option key={member.id} value={member.id}>{fullName(member)} - {roleLabel(member.role)}</option>)}
            </Select>
          </Field>
          <Field label="Date" required><Input type="date" value={attendanceForm.attendance_date} onChange={(event) => setAttendanceForm((current) => ({ ...current, attendance_date: event.target.value }))} /></Field>
          <Field label="Status">
            <Select value={attendanceForm.status} onChange={(event) => setAttendanceForm((current) => ({ ...current, status: event.target.value }))}>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="leave">On leave</option>
              <option value="half_day">Half day</option>
            </Select>
          </Field>
          <Field label="Check in"><Input type="time" value={attendanceForm.check_in} onChange={(event) => setAttendanceForm((current) => ({ ...current, check_in: event.target.value }))} /></Field>
          <Field label="Check out"><Input type="time" value={attendanceForm.check_out} onChange={(event) => setAttendanceForm((current) => ({ ...current, check_out: event.target.value }))} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Input value={attendanceForm.notes} onChange={(event) => setAttendanceForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Optional note…" /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(shiftModal)}
        onClose={() => setShiftModal(null)}
        title={shiftModal?.mode === 'edit' ? 'Edit shift' : 'Add shift to roster'}
        size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setShiftModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveShift}>{shiftModal?.mode === 'edit' ? 'Save changes' : 'Add shift'}</Button></div>}
      >
        <form onSubmit={saveShift} className="grid gap-4 sm:grid-cols-2">
          <Field label="Team member" required className="sm:col-span-2">
            <Select value={shiftForm.user_id} onChange={(event) => setShiftForm((current) => ({ ...current, user_id: event.target.value }))}>
              <option value="">Select a team member…</option>
              {users.map((member) => <option key={member.id} value={member.id}>{fullName(member)} - {roleLabel(member.role)}</option>)}
            </Select>
          </Field>
          <Field label="Shift date" required><Input type="date" value={shiftForm.shift_date} onChange={(event) => setShiftForm((current) => ({ ...current, shift_date: event.target.value }))} /></Field>
          <Field label="Shift type">
            <Select value={shiftForm.shift_type} onChange={(event) => {
              const preset = SHIFT_TYPES.find((item) => item.value === event.target.value);
              setShiftForm((current) => ({ ...current, shift_type: event.target.value, start_time: preset?.start || current.start_time, end_time: preset?.end || current.end_time }));
            }}>
              {SHIFT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="Start time" required><Input type="time" value={shiftForm.start_time} onChange={(event) => setShiftForm((current) => ({ ...current, start_time: event.target.value }))} /></Field>
          <Field label="End time" required><Input type="time" value={shiftForm.end_time} onChange={(event) => setShiftForm((current) => ({ ...current, end_time: event.target.value }))} /></Field>
          <Field label="Ward">
            <Select value={shiftForm.ward_id} onChange={(event) => setShiftForm((current) => ({ ...current, ward_id: event.target.value }))}>
              <option value="">Hospital-wide</option>
              {wards.map((ward) => <option key={ward.id} value={ward.id}>{ward.name}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={shiftForm.status} onChange={(event) => setShiftForm((current) => ({ ...current, status: event.target.value }))}>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="absent">Absent</option>
              <option value="leave">Leave</option>
            </Select>
          </Field>
          <Field label="Notes" className="sm:col-span-2"><Input value={shiftForm.notes} onChange={(event) => setShiftForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(scheduleModal)}
        onClose={() => setScheduleModal(null)}
        title={scheduleModal?.mode === 'edit' ? 'Edit doctor schedule' : 'Add doctor schedule'}
        description="Schedules define the bookable slots shown when booking an appointment."
        size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setScheduleModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveSchedule}>{scheduleModal?.mode === 'edit' ? 'Save changes' : 'Add schedule'}</Button></div>}
      >
        <form onSubmit={saveSchedule} className="grid gap-4 sm:grid-cols-2">
          <Field label="Doctor" required className="sm:col-span-2">
            <Select value={scheduleForm.doctor_id} onChange={(event) => setScheduleForm((current) => ({ ...current, doctor_id: event.target.value }))}>
              <option value="">Select a doctor…</option>
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
            </Select>
          </Field>
          <Field label="Day of week" required>
            <Select value={scheduleForm.day_of_week} onChange={(event) => setScheduleForm((current) => ({ ...current, day_of_week: Number(event.target.value) }))}>
              {DAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
            </Select>
          </Field>
          <Field label="Slot length (minutes)"><Input type="number" min="5" max="180" value={scheduleForm.slot_minutes} onChange={(event) => setScheduleForm((current) => ({ ...current, slot_minutes: event.target.value }))} /></Field>
          <Field label="Start time" required><Input type="time" value={scheduleForm.start_time} onChange={(event) => setScheduleForm((current) => ({ ...current, start_time: event.target.value }))} /></Field>
          <Field label="End time" required><Input type="time" value={scheduleForm.end_time} onChange={(event) => setScheduleForm((current) => ({ ...current, end_time: event.target.value }))} /></Field>
          <Field label="Maximum patients"><Input type="number" min="1" max="100" value={scheduleForm.max_patients} onChange={(event) => setScheduleForm((current) => ({ ...current, max_patients: event.target.value }))} /></Field>
          <Field label="Room number"><Input value={scheduleForm.room_no} onChange={(event) => setScheduleForm((current) => ({ ...current, room_no: event.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2"><input type="checkbox" checked={scheduleForm.is_active} onChange={(event) => setScheduleForm((current) => ({ ...current, is_active: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Schedule is active and bookable</label>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={confirm?.title || 'Confirm action'}
        description={confirm?.description}
        confirmLabel={confirm?.type === 'user' ? 'Deactivate account' : 'Confirm'}
      />
    </div>
  );
}
