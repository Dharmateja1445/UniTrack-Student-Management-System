
'use strict';

// ============================================
// UniTrack - Student Management System
// ============================================

const API = '';

let students = [];
let attendanceRecords = [];
let marksRecords = [];
let attendanceChart = null;

const $ = id => document.getElementById(id);

// ============================================
// HELPERS
// ============================================

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);
}

async function api(url, options = {}) {
    const response = await fetch(API + url, {
        credentials: 'same-origin',
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        window.location.href = '/login.html';
        throw new Error('Please log in again.');
    }

    if (!response.ok) {
        throw new Error(data.message || data.error || 'Something went wrong.');
    }

    return data;
}

function showMessage(message, type = 'success') {
    const area = $('messageArea');

    if (!area) {
        console.log(message);
        return;
    }

    area.textContent = message;
    area.className = `message-area ${type}`;
    area.style.display = 'block';

    setTimeout(() => {
        area.style.display = 'none';
    }, 3500);
}

function getToday() {
    const date = new Date();
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
        .toISOString().split('T')[0];
}

function formatDate(value) {
    if (!value) return '-';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value).slice(0, 10)
        : date.toLocaleDateString('en-IN');
}

function formatDateTime(value) {
    if (!value) return '-';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString('en-IN');
}

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? 0;
}

function getArray(data, ...keys) {
    if (Array.isArray(data)) return data;

    for (const key of keys) {
        if (Array.isArray(data?.[key])) return data[key];
    }

    return [];
}

function normalizeStudentId(record) {
    return String(
        record.student_id ??
        record.studentId ??
        record.id_student ??
        ''
    );
}

function generateReportId() {
    return 'UTR-' +
        Date.now().toString(36).toUpperCase() +
        '-' +
        Math.random().toString(36).substring(2, 7).toUpperCase();
}

// ============================================
// NAVIGATION
// ============================================

function showSection(section) {
    document.querySelectorAll('.section').forEach(item => {
        item.classList.remove('active');
    });

    document.querySelectorAll('.nav-link').forEach(item => {
        item.classList.remove('active');
    });

    const target = $(section + 'Section');
    if (target) target.classList.add('active');

    const link = document.querySelector(
        `.nav-link[data-section="${section}"]`
    );

    if (link) link.classList.add('active');

    const titles = {
        dashboard: 'Dashboard',
        students: 'Students',
        attendance: 'Attendance',
        marks: 'Marks & Grades',
        reports: 'Reports',
        activity: 'Activity Logs'
    };

    setText('pageTitle', titles[section] || 'UniTrack');

    if (section === 'dashboard') loadDashboard();
    if (section === 'students') loadStudents();
    if (section === 'attendance') loadAttendance();
    if (section === 'marks') loadMarks();
    if (section === 'reports') loadReports();
    if (section === 'activity') loadActivityLogs();
}

document.querySelectorAll('[data-section]').forEach(element => {
    element.addEventListener('click', event => {
        event.preventDefault();
        showSection(element.dataset.section);
    });
});

// ============================================
// ADMIN ACCOUNT
// ============================================

async function loadAdmin() {
    try {
        const data = await api('/me');
        const user = data.user || data;
        const username = user.username || user.name || 'Administrator';

        setText('sidebarAdminName', username);
        setText('topAdminName', username);
    } catch (error) {
        console.error('Admin information:', error.message);
    }
}

$('logoutBtn')?.addEventListener('click', async () => {
    try {
        await api('/logout', { method: 'POST' });
        window.location.href = '/login.html';
    } catch (error) {
        showMessage(error.message, 'error');
    }
});

// ============================================
// STUDENTS
// ============================================

async function loadStudents() {
    try {
        const data = await api('/students');

        students = getArray(data, 'students');

        renderStudents();
        populateStudentDropdowns();
        renderRecentStudents();

    } catch (error) {
        showMessage('Could not load students: ' + error.message, 'error');
    }
}

function renderStudents() {
    const body = $('studentsTableBody');
    if (!body) return;

    const search = ($('studentSearch')?.value || '').toLowerCase();

    const filtered = students.filter(student =>
        [
            student.id,
            student.name,
            student.course,
            student.email,
            student.phone
        ].join(' ').toLowerCase().includes(search)
    );

    if (!filtered.length) {
        body.innerHTML = '<tr><td colspan="6">No students found.</td></tr>';
        return;
    }

    body.innerHTML = filtered.map(student => `
        <tr>
            <td>${escapeHTML(student.id)}</td>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.course)}</td>
            <td>${escapeHTML(student.email || '-')}</td>
            <td>${escapeHTML(student.phone || '-')}</td>
            <td>
                <button class="btn btn-primary"
                    data-view-student="${escapeHTML(student.id)}">
                    👤 View
                </button>

                <button class="btn btn-secondary"
                    data-edit-student="${escapeHTML(student.id)}">
                    Edit
                </button>

                <button class="btn btn-danger"
                    data-delete-student="${escapeHTML(student.id)}">
                    Delete
                </button>
            </td>
        </tr>
    `).join('');
}

function renderRecentStudents() {
    const body = $('recentStudentsBody');
    if (!body) return;

    const recent = [...students].slice(0, 5);

    body.innerHTML = recent.length ? recent.map(student => `
        <tr>
            <td>${escapeHTML(student.id)}</td>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.course)}</td>
            <td>${escapeHTML(student.email || '-')}</td>
        </tr>
    `).join('') : '<tr><td colspan="4">No students found.</td></tr>';
}

function populateStudentDropdowns() {
    ['attendanceStudent', 'marksStudent', 'reportStudent'].forEach(id => {
        const select = $(id);
        if (!select) return;

        const previous = select.value;
        const isReport = id === 'reportStudent';

        select.innerHTML =
            `<option value="">${isReport ? 'All Students' : 'Choose student'}</option>` +
            students.map(student => `
                <option value="${escapeHTML(student.id)}">
                    ${escapeHTML(student.name)} (${escapeHTML(student.course)})
                </option>
            `).join('');

        if (previous) select.value = previous;
    });
}

$('studentSearch')?.addEventListener('input', renderStudents);

// ============================================
// ADD / EDIT STUDENT
// ============================================

function openStudentModal(student = null) {
    $('studentForm')?.reset();

    if ($('studentId')) $('studentId').value = student?.id || '';
    if ($('studentName')) $('studentName').value = student?.name || '';
    if ($('studentCourse')) $('studentCourse').value = student?.course || '';
    if ($('studentEmail')) $('studentEmail').value = student?.email || '';
    if ($('studentPhone')) $('studentPhone').value = student?.phone || '';
    if ($('studentAddress')) $('studentAddress').value = student?.address || '';

    setText('studentModalTitle', student ? 'Edit Student' : 'Add Student');

    const modal = $('studentModal');

    if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('show');
    }
}

function closeStudentModal() {
    const modal = $('studentModal');

    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}

$('addStudentBtn')?.addEventListener('click', () => openStudentModal());
$('closeStudentModal')?.addEventListener('click', closeStudentModal);
$('cancelStudentBtn')?.addEventListener('click', closeStudentModal);

$('studentForm')?.addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('studentId').value;

    const student = {
        name: $('studentName').value.trim(),
        course: $('studentCourse').value.trim(),
        email: $('studentEmail').value.trim(),
        phone: $('studentPhone').value.trim(),
        address: $('studentAddress').value.trim()
    };

    try {
        await api(id ? `/students/${id}` : '/students', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(student)
        });

        closeStudentModal();

        showMessage(
            id ? 'Student updated successfully.' : 'Student added successfully.'
        );

        await loadStudents();
        await loadDashboard();

    } catch (error) {
        showMessage(error.message, 'error');
    }
});

// ============================================
// STUDENT PROFILE
// ============================================

async function viewStudentProfile(id) {
    try {
        showMessage('Loading student profile...');

        const [profileData, attendanceData, marksData] = await Promise.all([
            api(`/students/${id}/profile`),
            api('/attendance'),
            api('/marks')
        ]);

        const profile = profileData.student || profileData;

        const attendance = getArray(
            attendanceData,
            'records',
            'attendance'
        ).filter(record => normalizeStudentId(record) === String(id));

        const marks = getArray(
            marksData,
            'records',
            'marks'
        ).filter(record => normalizeStudentId(record) === String(id));

        const present = attendance.filter(record =>
            String(record.status).toLowerCase() === 'present'
        ).length;

        const absent = attendance.filter(record =>
            String(record.status).toLowerCase() === 'absent'
        ).length;

        const late = attendance.filter(record =>
            String(record.status).toLowerCase() === 'late'
        ).length;

        const attendancePercentage = attendance.length
            ? ((present / attendance.length) * 100).toFixed(1)
            : '0.0';

        const totalObtained = marks.reduce(
            (sum, record) =>
                sum + Number(record.marks_obtained ?? record.marksObtained ?? 0),
            0
        );

        const totalPossible = marks.reduce(
            (sum, record) =>
                sum + Number(record.total_marks ?? record.totalMarks ?? 0),
            0
        );

        const average = totalPossible
            ? ((totalObtained / totalPossible) * 100).toFixed(1)
            : '0.0';

        const oldModal = $('profileModal');
        if (oldModal) oldModal.remove();

        const modal = document.createElement('div');
        modal.id = 'profileModal';

        modal.style.cssText = `
            display:flex;
            position:fixed;
            inset:0;
            z-index:9999;
            background:rgba(10,20,40,.75);
            align-items:center;
            justify-content:center;
            padding:20px;
            overflow-y:auto;
        `;

        const marksRows = marks.length
            ? marks.map(record => `
                <tr>
                    <td style="padding:12px;border-bottom:1px solid #eee;">
                        ${escapeHTML(record.subject || '-')}
                    </td>
                    <td style="padding:12px;border-bottom:1px solid #eee;text-align:center;">
                        ${escapeHTML(record.marks_obtained ?? record.marksObtained ?? 0)}
                    </td>
                    <td style="padding:12px;border-bottom:1px solid #eee;text-align:center;">
                        ${escapeHTML(record.total_marks ?? record.totalMarks ?? 0)}
                    </td>
                    <td style="padding:12px;border-bottom:1px solid #eee;text-align:center;">
                        ${escapeHTML(record.grade || '-')}
                    </td>
                </tr>
            `).join('')
            : '<tr><td colspan="4" style="padding:15px;text-align:center;">No marks recorded yet.</td></tr>';

        modal.innerHTML = `
            <div style="
                background:#fff;
                width:100%;
                max-width:850px;
                max-height:90vh;
                overflow-y:auto;
                border-radius:20px;
                color:#14213d;
                box-shadow:0 25px 70px rgba(0,0,0,.3);
            ">
                <div style="
                    background:linear-gradient(135deg,#14213d,#3157d5);
                    color:white;
                    padding:28px;
                    display:flex;
                    align-items:center;
                    gap:20px;
                    flex-wrap:wrap;
                ">
                    <div style="
                        width:75px;
                        height:75px;
                        min-width:75px;
                        border-radius:50%;
                        background:white;
                        color:#3157d5;
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        font-size:30px;
                        font-weight:bold;
                    ">
                        ${escapeHTML((profile.name || 'S').charAt(0).toUpperCase())}
                    </div>

                    <div style="flex:1;">
                        <small>UNITRACK STUDENT PROFILE</small>
                        <h2 style="margin:7px 0;">
                            ${escapeHTML(profile.name || 'Student')}
                        </h2>
                        <p style="margin:0;">
                            Student ID: ${escapeHTML(profile.id)}
                            | ${escapeHTML(profile.course || '-')}
                        </p>
                    </div>

                    <button id="closeProfileModal"
                        style="background:white;color:#14213d;border:0;padding:10px 16px;border-radius:8px;cursor:pointer;">
                        ✕ Close
                    </button>
                </div>

                <div style="padding:28px;">
                    <h3>📋 Personal Information</h3>

                    <div style="
                        display:grid;
                        grid-template-columns:repeat(auto-fit,minmax(200px,1fr));
                        gap:15px;
                        margin:18px 0 28px;
                    ">
                        <div>
                            <small style="color:#64748b;">Email Address</small>
                            <p><strong>${escapeHTML(profile.email || 'Not provided')}</strong></p>
                        </div>
                        <div>
                            <small style="color:#64748b;">Phone Number</small>
                            <p><strong>${escapeHTML(profile.phone || 'Not provided')}</strong></p>
                        </div>
                        <div>
                            <small style="color:#64748b;">Address</small>
                            <p><strong>${escapeHTML(profile.address || 'Not provided')}</strong></p>
                        </div>
                    </div>

                    <hr style="border:0;border-top:1px solid #e5e7eb;">

                    <h3 style="margin-top:25px;">📅 Attendance Overview</h3>

                    <div style="
                        display:grid;
                        grid-template-columns:repeat(auto-fit,minmax(130px,1fr));
                        gap:12px;
                        margin:18px 0;
                    ">
                        <div style="background:#edf2ff;padding:18px;border-radius:12px;">
                            <small>Total Records</small>
                            <h2>${attendance.length}</h2>
                        </div>
                        <div style="background:#dcfce7;padding:18px;border-radius:12px;">
                            <small>Present</small>
                            <h2 style="color:#15803d;">${present}</h2>
                        </div>
                        <div style="background:#fee2e2;padding:18px;border-radius:12px;">
                            <small>Absent</small>
                            <h2 style="color:#dc2626;">${absent}</h2>
                        </div>
                        <div style="background:#fef3c7;padding:18px;border-radius:12px;">
                            <small>Late</small>
                            <h2 style="color:#b45309;">${late}</h2>
                        </div>
                    </div>

                    <p><strong>Attendance Percentage: ${attendancePercentage}%</strong></p>

                    <div style="height:12px;background:#e5e7eb;border-radius:20px;overflow:hidden;">
                        <div style="height:100%;width:${Math.min(100, Number(attendancePercentage))}%;background:#16a34a;"></div>
                    </div>

                    <hr style="border:0;border-top:1px solid #e5e7eb;margin:28px 0;">

                    <h3>🏆 Academic Performance</h3>

                    <div style="
                        display:grid;
                        grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
                        gap:12px;
                        margin:18px 0;
                    ">
                        <div style="background:#edf2ff;padding:18px;border-radius:12px;">
                            <small>Subjects</small>
                            <h2>${marks.length}</h2>
                        </div>
                        <div style="background:#dcfce7;padding:18px;border-radius:12px;">
                            <small>Marks Obtained</small>
                            <h2>${totalObtained}</h2>
                        </div>
                        <div style="background:#fef3c7;padding:18px;border-radius:12px;">
                            <small>Overall Percentage</small>
                            <h2>${average}%</h2>
                        </div>
                    </div>

                    <p><strong>Academic Progress</strong></p>

                    <div style="height:12px;background:#e5e7eb;border-radius:20px;overflow:hidden;">
                        <div style="height:100%;width:${Math.min(100, Number(average))}%;background:#3157d5;"></div>
                    </div>

                    <h3 style="margin-top:28px;">📝 Subject-wise Results</h3>

                    <div style="overflow-x:auto;">
                        <table style="width:100%;border-collapse:collapse;text-align:left;">
                            <thead>
                                <tr style="background:#edf2ff;">
                                    <th style="padding:13px;">Subject</th>
                                    <th style="padding:13px;text-align:center;">Obtained</th>
                                    <th style="padding:13px;text-align:center;">Total</th>
                                    <th style="padding:13px;text-align:center;">Grade</th>
                                </tr>
                            </thead>
                            <tbody>${marksRows}</tbody>
                        </table>
                    </div>

                    <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:28px;">
                        <button id="printStudentProfile"
                            style="background:#3157d5;color:white;border:0;padding:12px 20px;border-radius:8px;cursor:pointer;">
                            🖨️ Print / Save as PDF
                        </button>
                        <button id="closeProfileBottom"
                            style="background:#e5e7eb;color:#14213d;border:0;padding:12px 20px;border-radius:8px;cursor:pointer;">
                            Close
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        $('closeProfileModal').addEventListener('click', () => modal.remove());
        $('closeProfileBottom').addEventListener('click', () => modal.remove());

        modal.addEventListener('click', event => {
            if (event.target === modal) modal.remove();
        });

        $('printStudentProfile').addEventListener('click', () => {
            const reportId = generateReportId();
            const generatedDate = new Date().toLocaleString('en-IN');

            const content = modal.firstElementChild.innerHTML;
            const printWindow = window.open('', '_blank');

            if (!printWindow) {
                showMessage('Please allow popups to print the profile.', 'error');
                return;
            }

            printWindow.document.open();

            printWindow.document.write(`
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="UTF-8">
                    <title>UniTrack Student Profile Report</title>
                    <style>
                        @page { size:A4 portrait; margin:12mm; }
                        * { box-sizing:border-box; }
                        body {
                            font-family:Arial,sans-serif;
                            color:#14213d;
                            background:white;
                            font-size:12px;
                            line-height:1.5;
                            margin:0;
                        }
                        .report-header {
                            border-bottom:3px solid #3157d5;
                            padding-bottom:12px;
                            margin-bottom:15px;
                        }
                        .brand {
                            font-size:25px;
                            font-weight:800;
                            color:#3157d5;
                        }
                        .tagline { color:#64748b;font-size:11px; }
                        .report-title {
                            text-align:center;
                            font-size:18px;
                            font-weight:bold;
                            margin:18px 0;
                        }
                        .report-meta {
                            background:#edf2ff;
                            border:1px solid #dbe4ff;
                            padding:10px;
                            margin-bottom:18px;
                            font-size:10px;
                        }
                        .report-meta p { margin:3px 0; }
                        #print-content {
                            width:100%!important;
                            max-width:none!important;
                            max-height:none!important;
                            height:auto!important;
                            overflow:visible!important;
                            border-radius:0!important;
                            box-shadow:none!important;
                        }
                        #print-content button { display:none!important; }
                        #print-content table {
                            width:100%;
                            border-collapse:collapse;
                        }
                        #print-content th,
                        #print-content td {
                            border:1px solid #dce2ec;
                            padding:8px;
                            font-size:11px;
                        }
                        #print-content th { background:#edf2ff!important; }
                        #print-content tr { page-break-inside:avoid; }
                        .report-footer {
                            border-top:1px solid #dce2ec;
                            margin-top:25px;
                            padding-top:10px;
                            text-align:center;
                            font-size:10px;
                            color:#64748b;
                        }
                        @media print {
                            body {
                                print-color-adjust:exact;
                                -webkit-print-color-adjust:exact;
                            }
                            button { display:none!important; }
                        }
                    </style>
                </head>
                <body>
                    <div class="report-header">
                        <div class="brand">UniTrack</div>
                        <div class="tagline">Student Management System</div>
                    </div>

                    <div class="report-title">STUDENT PROFILE REPORT</div>

                    <div class="report-meta">
                        <p><strong>Report ID:</strong> ${reportId}</p>
                        <p><strong>Generated Date:</strong> ${generatedDate}</p>
                        <p><strong>Document Type:</strong> Student Academic Profile</p>
                    </div>

                    <div id="print-content">${content}</div>

                    <div class="report-footer">
                        <strong>UniTrack</strong> - Student Management System
                        <br>Electronically generated report.
                        <br>Report Reference: ${reportId}
                    </div>

                    <script>
                        window.onload = function() {
                            setTimeout(function() {
                                window.focus();
                                window.print();
                            }, 500);
                        };
                    <\/script>
                </body>
                </html>
            `);

            printWindow.document.close();
        });

    } catch (error) {
        showMessage('Could not load student profile: ' + error.message, 'error');
    }
}

// ============================================
// STUDENT TABLE ACTIONS
// ============================================

$('studentsTableBody')?.addEventListener('click', async event => {
    const viewButton = event.target.closest('[data-view-student]');
    const editButton = event.target.closest('[data-edit-student]');
    const deleteButton = event.target.closest('[data-delete-student]');

    if (viewButton) {
        await viewStudentProfile(viewButton.dataset.viewStudent);
        return;
    }

    if (editButton) {
        const student = students.find(item =>
            String(item.id) === editButton.dataset.editStudent
        );

        if (student) openStudentModal(student);
        return;
    }

    if (deleteButton) {
        const id = deleteButton.dataset.deleteStudent;

        if (!confirm('Are you sure you want to delete this student?')) return;

        try {
            await api(`/students/${id}`, { method: 'DELETE' });

            showMessage('Student deleted successfully.');

            await loadStudents();
            await loadDashboard();

        } catch (error) {
            showMessage(error.message, 'error');
        }
    }
});

// ============================================
// ATTENDANCE
// ============================================

async function loadAttendance() {
    try {
        const date = $('attendanceFilterDate')?.value || '';

        const data = await api(
            '/attendance' + (date ? `?date=${encodeURIComponent(date)}` : '')
        );

        attendanceRecords = getArray(data, 'records', 'attendance');

        renderAttendance();

    } catch (error) {
        showMessage('Could not load attendance: ' + error.message, 'error');
    }
}

function renderAttendance() {
    const body = $('attendanceTableBody');
    if (!body) return;

    if (!attendanceRecords.length) {
        body.innerHTML = '<tr><td colspan="6">No attendance records found.</td></tr>';
        return;
    }

    body.innerHTML = attendanceRecords.map(record => `
        <tr>
            <td>${escapeHTML(record.id)}</td>
            <td>${escapeHTML(record.student_name || record.name || '-')}</td>
            <td>${escapeHTML(record.course || '-')}</td>
            <td>${escapeHTML(formatDate(record.date))}</td>
            <td>${escapeHTML(record.status)}</td>
            <td>
                <button class="btn btn-danger"
                    data-delete-attendance="${escapeHTML(record.id)}">
                    Delete
                </button>
            </td>
        </tr>
    `).join('');
}

if ($('attendanceDate')) $('attendanceDate').value = getToday();
if ($('attendanceFilterDate')) $('attendanceFilterDate').value = getToday();

$('attendanceFilterDate')?.addEventListener('change', loadAttendance);

$('attendanceForm')?.addEventListener('submit', async event => {
    event.preventDefault();

    const record = {
        studentId: Number($('attendanceStudent').value),
        date: $('attendanceDate').value,
        status: $('attendanceStatus').value
    };

    try {
        await api('/attendance', {
            method: 'POST',
            body: JSON.stringify(record)
        });

        showMessage('Attendance saved successfully.');

        await loadAttendance();
        await loadDashboard();

    } catch (error) {
        showMessage(error.message, 'error');
    }
});

$('attendanceTableBody')?.addEventListener('click', async event => {
    const button = event.target.closest('[data-delete-attendance]');
    if (!button) return;

    if (!confirm('Delete this attendance record?')) return;

    try {
        await api(`/attendance/${button.dataset.deleteAttendance}`, {
            method: 'DELETE'
        });

        showMessage('Attendance record deleted.');

        await loadAttendance();
        await loadDashboard();

    } catch (error) {
        showMessage(error.message, 'error');
    }
});

// ============================================
// MARKS AND GRADES
// ============================================

async function loadMarks() {
    try {
        const data = await api('/marks');

        marksRecords = getArray(data, 'records', 'marks');

        renderMarks();

    } catch (error) {
        showMessage('Could not load marks: ' + error.message, 'error');
    }
}

function renderMarks() {
    const body = $('marksTableBody');
    if (!body) return;

    const search = ($('marksSearch')?.value || '').toLowerCase();

    const filtered = marksRecords.filter(record =>
        [
            record.student_name,
            record.subject,
            record.course,
            record.grade
        ].join(' ').toLowerCase().includes(search)
    );

    if (!filtered.length) {
        body.innerHTML = '<tr><td colspan="8">No marks records found.</td></tr>';
        return;
    }

    body.innerHTML = filtered.map(record => {
        const obtained = Number(
            record.marks_obtained ?? record.marksObtained ?? 0
        );

        const total = Number(
            record.total_marks ?? record.totalMarks ?? 0
        );

        const percentage = record.percentage ?? (
            total > 0 ? (obtained / total * 100).toFixed(2) : 0
        );

        return `
            <tr>
                <td>${escapeHTML(record.id)}</td>
                <td>${escapeHTML(record.student_name || '-')}</td>
                <td>${escapeHTML(record.subject)}</td>
                <td>${escapeHTML(obtained)}</td>
                <td>${escapeHTML(total)}</td>
                <td>${escapeHTML(percentage)}%</td>
                <td>${escapeHTML(record.grade || '-')}</td>
                <td>
                    <button class="btn btn-danger"
                        data-delete-mark="${escapeHTML(record.id)}">
                        Delete
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

$('marksSearch')?.addEventListener('input', renderMarks);

$('marksForm')?.addEventListener('submit', async event => {
    event.preventDefault();

    const obtained = Number($('marksObtained').value);
    const total = Number($('totalMarksInput').value);

    if (obtained < 0 || total <= 0 || obtained > total) {
        showMessage(
            'Enter valid marks. Obtained marks cannot exceed total marks.',
            'error'
        );
        return;
    }

    const record = {
        studentId: Number($('marksStudent').value),
        subject: $('marksSubject').value.trim(),
        marksObtained: obtained,
        totalMarks: total
    };

    try {
        await api('/marks', {
            method: 'POST',
            body: JSON.stringify(record)
        });

        $('marksForm').reset();

        if ($('totalMarksInput')) $('totalMarksInput').value = 100;

        showMessage('Marks saved successfully.');

        await loadMarks();
        await loadDashboard();

    } catch (error) {
        showMessage(error.message, 'error');
    }
});

$('marksTableBody')?.addEventListener('click', async event => {
    const button = event.target.closest('[data-delete-mark]');
    if (!button) return;

    if (!confirm('Delete this marks record?')) return;

    try {
        await api(`/marks/${button.dataset.deleteMark}`, {
            method: 'DELETE'
        });

        showMessage('Marks record deleted.');

        await loadMarks();
        await loadDashboard();

    } catch (error) {
        showMessage(error.message, 'error');
    }
});

// ============================================
// DASHBOARD AND CHART
// ============================================

async function loadDashboard() {
    try {
        const [stats, attendanceData] = await Promise.all([
            api('/dashboard/stats'),
            api('/attendance/summary')
        ]);

        setText('totalStudents', stats.totalStudents ?? 0);
        setText('presentCount', stats.presentCount ?? stats.present ?? 0);
        setText('absentCount', stats.absentCount ?? stats.absent ?? 0);
        setText('totalMarks', stats.totalMarks ?? stats.totalMarksRecords ?? 0);

        renderAttendanceChart(attendanceData);
        renderRecentStudents();

    } catch (error) {
        console.error('Dashboard loading:', error.message);
    }
}

function renderAttendanceChart(data) {
    const canvas = $('attendanceChart');

    if (!canvas || typeof Chart === 'undefined') return;

    let summary = data;

    if (Array.isArray(data)) {
        summary = {
            present: data.filter(x => x.status === 'Present').length,
            absent: data.filter(x => x.status === 'Absent').length,
            late: data.filter(x => x.status === 'Late').length
        };
    }

    summary = summary || {};

    const present = Number(summary.present ?? summary.presentCount ?? 0);
    const absent = Number(summary.absent ?? summary.absentCount ?? 0);
    const late = Number(summary.late ?? summary.lateCount ?? 0);

    if (attendanceChart) attendanceChart.destroy();

    attendanceChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: ['Present', 'Absent', 'Late'],
            datasets: [{
                data: [present, absent, late],
                backgroundColor: ['#16a34a', '#dc2626', '#f59e0b'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

$('refreshDashboardBtn')?.addEventListener('click', async () => {
    await loadStudents();
    await loadDashboard();

    showMessage('Dashboard refreshed.');
});

// ============================================
// ACTIVITY LOGS
// ============================================

async function loadActivityLogs() {
    try {
        const data = await api('/activity-logs');
        const logs = getArray(data, 'logs');

        const body = $('activityTableBody');
        if (!body) return;

        body.innerHTML = logs.length ? logs.map(log => `
            <tr>
                <td>${escapeHTML(log.id)}</td>
                <td>${escapeHTML(log.action || log.activity || '-')}</td>
                <td>${escapeHTML(log.description || log.details || '-')}</td>
                <td>${escapeHTML(formatDateTime(log.created_at))}</td>
            </tr>
        `).join('') : '<tr><td colspan="4">No activity logs found.</td></tr>';

    } catch (error) {
        showMessage('Could not load activity logs: ' + error.message, 'error');
    }
}

$('refreshActivityBtn')?.addEventListener('click', loadActivityLogs);

// ============================================
// CSV EXPORT
// ============================================

function downloadCSV(filename, rows) {
    if (!rows.length) {
        showMessage('There are no records to export.', 'error');
        return;
    }

    const csv = rows.map(row =>
        row.map(value =>
            `"${String(value ?? '').replace(/"/g, '""')}"`
        ).join(',')
    ).join('\n');

    const blob = new Blob(['\uFEFF' + csv], {
        type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showMessage('CSV report downloaded.');
}

$('exportStudentsBtn')?.addEventListener('click', async () => {
    if (!students.length) await loadStudents();

    downloadCSV('UniTrack_Students.csv', [
        ['ID', 'Name', 'Course', 'Email', 'Phone', 'Address'],
        ...students.map(student => [
            student.id,
            student.name,
            student.course,
            student.email,
            student.phone,
            student.address
        ])
    ]);
});

$('exportAttendanceBtn')?.addEventListener('click', async () => {
    await loadAttendance();

    downloadCSV('UniTrack_Attendance.csv', [
        ['ID', 'Student', 'Course', 'Date', 'Status'],
        ...attendanceRecords.map(record => [
            record.id,
            record.student_name || record.name,
            record.course,
            record.date,
            record.status
        ])
    ]);
});

$('exportMarksBtn')?.addEventListener('click', async () => {
    await loadMarks();

    downloadCSV('UniTrack_Marks.csv', [
        ['ID', 'Student', 'Subject', 'Marks Obtained', 'Total Marks', 'Grade'],
        ...marksRecords.map(record => [
            record.id,
            record.student_name,
            record.subject,
            record.marks_obtained ?? record.marksObtained,
            record.total_marks ?? record.totalMarks,
            record.grade
        ])
    ]);
});

// ============================================
// ADVANCED REPORTS
// ============================================

async function loadReports() {
    try {
        const [attendanceData, marksData] = await Promise.all([
            api('/attendance'),
            api('/marks')
        ]);

        attendanceRecords = getArray(
            attendanceData,
            'records',
            'attendance'
        );

        marksRecords = getArray(
            marksData,
            'records',
            'marks'
        );

        updateReportStatistics();
        generateReportsPreview();

    } catch (error) {
        showMessage('Could not load reports: ' + error.message, 'error');
    }
}

function getReportStudentName(record) {
    if (record.student_name || record.name) {
        return record.student_name || record.name;
    }

    const studentId = normalizeStudentId(record);

    const student = students.find(item =>
        String(item.id) === studentId
    );

    return student?.name || 'Unknown Student';
}

function getReportStudentCourse(record) {
    if (record.course) return record.course;

    const studentId = normalizeStudentId(record);

    const student = students.find(item =>
        String(item.id) === studentId
    );

    return student?.course || '-';
}

function getReportMarks(record) {
    const obtained = Number(
        record.marks_obtained ??
        record.marksObtained ??
        0
    );

    const total = Number(
        record.total_marks ??
        record.totalMarks ??
        0
    );

    return {
        obtained,
        total,
        percentage: total > 0 ? obtained / total * 100 : 0
    };
}

function updateReportStatistics() {
    setText('reportTotalStudents', students.length);
    setText('reportAttendanceRecords', attendanceRecords.length);
    setText('reportMarksRecords', marksRecords.length);

    const totalObtained = marksRecords.reduce(
        (sum, record) => sum + getReportMarks(record).obtained,
        0
    );

    const totalPossible = marksRecords.reduce(
        (sum, record) => sum + getReportMarks(record).total,
        0
    );

    const average = totalPossible > 0
        ? (totalObtained / totalPossible * 100).toFixed(1)
        : '0.0';

    setText('reportAverageMarks', average + '%');
}

function getFilteredReportData() {
    const type = $('reportType')?.value || 'all';
    const studentId = $('reportStudent')?.value || '';
    const startDate = $('reportStartDate')?.value || '';
    const endDate = $('reportEndDate')?.value || '';

    const selectedStudents = students.filter(student =>
        !studentId || String(student.id) === studentId
    );

    const selectedAttendance = attendanceRecords.filter(record => {
        if (
            studentId &&
            normalizeStudentId(record) !== studentId
        ) {
            return false;
        }

        const recordDate = String(record.date || '').slice(0, 10);

        if (startDate && recordDate && recordDate < startDate) return false;
        if (endDate && recordDate && recordDate > endDate) return false;

        return true;
    });

    const selectedMarks = marksRecords.filter(record => {
        if (
            studentId &&
            normalizeStudentId(record) !== studentId
        ) {
            return false;
        }

        const rawDate = record.date || record.created_at || record.createdAt;
        const recordDate = rawDate
            ? String(rawDate).slice(0, 10)
            : '';

        // Undated marks remain included because no date can be verified.
        if (startDate && recordDate && recordDate < startDate) return false;
        if (endDate && recordDate && recordDate > endDate) return false;

        return true;
    });

    return {
        type,
        selectedStudents,
        selectedAttendance,
        selectedMarks
    };
}

function getReportRows() {
    const {
        type,
        selectedStudents,
        selectedAttendance,
        selectedMarks
    } = getFilteredReportData();

    const rows = [];

    if (type === 'all' || type === 'students') {
        selectedStudents.forEach(student => {
            rows.push([
                'Student',
                student.id,
                student.name,
                student.course || '-',
                '-',
                student.email || '-'
            ]);
        });
    }

    if (type === 'all' || type === 'attendance') {
        selectedAttendance.forEach(record => {
            rows.push([
                'Attendance',
                record.id,
                getReportStudentName(record),
                getReportStudentCourse(record),
                record.date ? formatDate(record.date) : '-',
                record.status || '-'
            ]);
        });
    }

    if (type === 'all' || type === 'marks') {
        selectedMarks.forEach(record => {
            const marks = getReportMarks(record);

            const date = record.date || record.created_at || record.createdAt;

            rows.push([
                'Marks',
                record.id,
                getReportStudentName(record),
                record.subject || '-',
                date ? formatDate(date) : '-',
                `${marks.obtained}/${marks.total} (${marks.percentage.toFixed(1)}%)`
            ]);
        });
    }

    return rows;
}

function generateReportsPreview() {
    const head = $('reportPreviewHead');
    const body = $('reportPreviewBody');

    if (!head || !body) return;

    const {
        selectedStudents,
        selectedAttendance,
        selectedMarks
    } = getFilteredReportData();

    const headers = [
        'Record Type',
        'Record ID',
        'Student',
        'Details',
        'Date',
        'Result'
    ];

    head.innerHTML = `
        <tr>
            ${headers.map(header => `
                <th>${escapeHTML(header)}</th>
            `).join('')}
        </tr>
    `;

    const rows = getReportRows();

    body.innerHTML = rows.length
        ? rows.map(row => `
            <tr>
                ${row.map(value => `
                    <td>${escapeHTML(value)}</td>
                `).join('')}
            </tr>
        `).join('')
        : '<tr><td colspan="6">No records found for the selected filters.</td></tr>';

    setText('previewStudents', selectedStudents.length);

    const present = selectedAttendance.filter(record =>
        String(record.status).toLowerCase() === 'present'
    ).length;

    const absent = selectedAttendance.filter(record =>
        String(record.status).toLowerCase() === 'absent'
    ).length;

    setText('previewPresent', present);
    setText('previewAbsent', absent);

    const totalObtained = selectedMarks.reduce(
        (sum, record) => sum + getReportMarks(record).obtained,
        0
    );

    const totalPossible = selectedMarks.reduce(
        (sum, record) => sum + getReportMarks(record).total,
        0
    );

    const average = totalPossible > 0
        ? (totalObtained / totalPossible * 100).toFixed(1)
        : '0.0';

    setText('previewAverage', average + '%');
}

// CSV export for filtered reports.
$('downloadReportCSV')?.addEventListener('click', () => {
    const rows = [
        [
            'Record Type',
            'Record ID',
            'Student',
            'Details',
            'Date',
            'Result'
        ],
        ...getReportRows()
    ];

    if (rows.length === 1) {
        showMessage('No records available for this report.', 'error');
        return;
    }

    downloadCSV(
        'UniTrack_Report_' + getToday() + '.csv',
        rows
    );
});

// ============================================
// REPORT PRINTING
// ============================================

function buildPrintableReport() {
    const reportId = generateReportId();
    const generatedDate = new Date().toLocaleString('en-IN');

    const type = $('reportType')?.value || 'all';

    const typeNames = {
        all: 'Complete Report',
        students: 'Student Report',
        attendance: 'Attendance Report',
        marks: 'Marks Report'
    };

    const previewTable = $('reportPreviewHead')?.parentElement;

    const tableHTML = previewTable
        ? previewTable.outerHTML
        : '<p>No report data available.</p>';

    const summary = {
        students: $('previewStudents')?.textContent || '0',
        present: $('previewPresent')?.textContent || '0',
        absent: $('previewAbsent')?.textContent || '0',
        average: $('previewAverage')?.textContent || '0%'
    };

    return `
        <div style="font-family:Arial,sans-serif;color:#14213d;">
            <div style="border-bottom:3px solid #3157d5;padding-bottom:12px;margin-bottom:20px;">
                <h1 style="color:#3157d5;margin:0;">UniTrack</h1>
                <p style="margin:5px 0;color:#64748b;">Student Management System</p>
            </div>

            <h2 style="text-align:center;">
                ${escapeHTML(typeNames[type] || 'Report')}
            </h2>

            <div style="background:#edf2ff;padding:12px;margin-bottom:20px;border:1px solid #dbe4ff;">
                <p><strong>Report ID:</strong> ${reportId}</p>
                <p><strong>Generated:</strong> ${generatedDate}</p>
                <p><strong>Report Type:</strong> ${escapeHTML(typeNames[type] || type)}</p>
            </div>

            <h3>Report Summary</h3>
            <p>Students: <strong>${escapeHTML(summary.students)}</strong></p>
            <p>Present Records: <strong>${escapeHTML(summary.present)}</strong></p>
            <p>Absent Records: <strong>${escapeHTML(summary.absent)}</strong></p>
            <p>Average Marks: <strong>${escapeHTML(summary.average)}</strong></p>

            <h3 style="margin-top:25px;">Detailed Records</h3>

            ${tableHTML}

            <div style="margin-top:30px;padding-top:12px;border-top:1px solid #ddd;text-align:center;color:#64748b;font-size:11px;">
                <strong>UniTrack</strong> - Student Management System
                <br>Electronically generated report.
                <br>Reference: ${reportId}
            </div>
        </div>
    `;
}

function printFilteredReport() {
    const rows = getReportRows();

    if (!rows.length) {
        showMessage('No records available to print.', 'error');
        return;
    }

    const reportHTML = buildPrintableReport();
    const printWindow = window.open('', '_blank');

    if (!printWindow) {
        showMessage('Please allow popups to print the report.', 'error');
        return;
    }

    printWindow.document.open();

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <title>UniTrack Report</title>

            <style>
                @page {
                    size:A4 landscape;
                    margin:12mm;
                }

                body {
                    font-family:Arial,sans-serif;
                    font-size:12px;
                    line-height:1.5;
                    color:#14213d;
                }

                table {
                    width:100%;
                    border-collapse:collapse;
                    margin-top:15px;
                }

                th, td {
                    border:1px solid #dce2ec;
                    padding:8px;
                    text-align:left;
                    font-size:10px;
                    overflow-wrap:anywhere;
                }

                th {
                    background:#edf2ff!important;
                }

                tr {
                    page-break-inside:avoid;
                }

                * {
                    print-color-adjust:exact;
                    -webkit-print-color-adjust:exact;
                }
            </style>
        </head>

        <body>
            ${reportHTML}

            <script>
                window.onload = function() {
                    setTimeout(function() {
                        window.focus();
                        window.print();
                    }, 500);
                };
            <\/script>
        </body>
        </html>
    `);

    printWindow.document.close();
}

// ============================================
// PDF EXPORT
// ============================================

async function downloadFilteredReportPDF() {
    if (typeof html2pdf === 'undefined') {
        showMessage(
            'PDF library is not loaded. Please refresh the page.',
            'error'
        );
        return;
    }

    const rows = getReportRows();

    if (!rows.length) {
        showMessage('No records available for this report.', 'error');
        return;
    }

    const wrapper = document.createElement('div');

    wrapper.style.cssText = `
        position:fixed;
        left:-10000px;
        top:0;
        width:1000px;
        padding:25px;
        background:white;
        color:#14213d;
        z-index:-1;
    `;

    wrapper.innerHTML = buildPrintableReport();
    document.body.appendChild(wrapper);

    try {
        await html2pdf()
            .set({
                margin: 10,
                filename: 'UniTrack_Report_' + getToday() + '.pdf',
                image: {
                    type: 'jpeg',
                    quality: 0.98
                },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: '#ffffff'
                },
                jsPDF: {
                    unit: 'mm',
                    format: 'a4',
                    orientation: 'landscape'
                },
                pagebreak: {
                    mode: ['css', 'legacy']
                }
            })
            .from(wrapper)
            .save();

        showMessage('PDF report downloaded successfully.');

    } catch (error) {
        showMessage('Could not generate PDF: ' + error.message, 'error');
    } finally {
        wrapper.remove();
    }
}

// ============================================
// REPORT EVENT LISTENERS
// ============================================

[
    'reportType',
    'reportStudent',
    'reportStartDate',
    'reportEndDate'
].forEach(id => {
    $(id)?.addEventListener('change', generateReportsPreview);
});

$('generateReportBtn')?.addEventListener('click', generateReportsPreview);

$('downloadReportPDF')?.addEventListener(
    'click',
    downloadFilteredReportPDF
);

$('printReportBtn')?.addEventListener(
    'click',
    printFilteredReport
);

// ============================================
// INITIALIZE APPLICATION
// ============================================

async function initializeApp() {
    await loadAdmin();
    await loadStudents();
    await loadDashboard();
    await loadAttendance();
    await loadMarks();
}

initializeApp();
