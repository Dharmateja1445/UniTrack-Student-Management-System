
const express = require('express');
const path = require('path');
const db = require('./db');
const bcrypt = require('bcrypt');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET || 'student-management-local-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 60 * 60 * 1000,
        sameSite: 'lax',
        secure: false
    }
}));

function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });
}

function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: 'Please login first'
        });
    }
    next();
}

function validId(id) {
    return Number.isInteger(Number(id)) && Number(id) > 0;
}

function validGender(gender) {
    return ['Male', 'Female'].includes(gender);
}

function calculateGrade(percentage) {
    if (percentage >= 90) return 'A+';
    if (percentage >= 80) return 'A';
    if (percentage >= 70) return 'B';
    if (percentage >= 60) return 'C';
    if (percentage >= 50) return 'D';
    return 'F';
}

async function checkStudent(id) {
    const rows = await query(
        'SELECT id FROM students WHERE id = ?',
        [id]
    );
    return rows.length > 0;
}

async function logActivity(req, action, details = '') {
    try {
        await query(
            `INSERT INTO activity_logs
            (user_id, action, details)
            VALUES (?, ?, ?)`,
            [req.session.user?.id || null, action, details]
        );
    } catch (err) {
        console.error('Activity log error:', err.message);
    }
}

async function initializeTables() {
    await query(`
        CREATE TABLE IF NOT EXISTS attendance (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            attendance_date DATE NOT NULL,
            status ENUM('Present', 'Absent', 'Late') NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_student_attendance
            (student_id, attendance_date)
        )
    `);

    await query(`
        CREATE TABLE IF NOT EXISTS marks (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            subject VARCHAR(100) NOT NULL,
            marks_obtained DECIMAL(5,2) NOT NULL,
            total_marks DECIMAL(5,2) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_student_subject
            (student_id, subject)
        )
    `);

    await query(`
        CREATE TABLE IF NOT EXISTS activity_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NULL,
            action VARCHAR(100) NOT NULL,
            details TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    const genderColumn = await query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'students'
        AND COLUMN_NAME = 'gender'
    `);

    if (genderColumn.length === 0) {
        await query(`
            ALTER TABLE students
            ADD COLUMN gender VARCHAR(10) NULL
        `);
    }

    console.log('Project tables checked successfully.');
}

app.get('/', (req, res) => {
    if (req.session.user) {
        return res.sendFile(
            path.join(__dirname, 'public', 'index.html')
        );
    }

    res.sendFile(
        path.join(__dirname, 'public', 'login.html')
    );
});

app.get('/index.html', (req, res) => {
    res.redirect('/');
});

app.use(express.static(path.join(__dirname, 'public'), {
    index: false
}));

app.get('/health', async (req, res) => {
    try {
        await query('SELECT 1');

        res.json({
            status: 'running',
            database: 'connected'
        });

    } catch (err) {
        res.status(500).json({
            status: 'running',
            database: 'disconnected',
            error: err.message
        });
    }
});

app.post('/register', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (
            !username ||
            !password ||
            password.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: 'Username and password of at least 8 characters are required'
            });
        }

        const users = await query(
            'SELECT COUNT(*) AS total FROM users'
        );

        if (users[0].total > 0) {
            return res.status(403).json({
                success: false,
                message: 'Admin registration is already completed'
            });
        }

        const hash = await bcrypt.hash(password, 12);

        await query(
            'INSERT INTO users (username, password) VALUES (?, ?)',
            [username.trim(), hash]
        );

        res.status(201).json({
            success: true,
            message: 'Admin registered successfully'
        });

    } catch (err) {
        console.error('Registration error:', err);

        res.status(500).json({
            success: false,
            message: 'Registration failed'
        });
    }
});

app.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Enter username and password'
            });
        }

        const users = await query(
            'SELECT * FROM users WHERE username = ?',
            [username.trim()]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password'
            });
        }

        const user = users[0];

        const validPassword = await bcrypt.compare(
            password,
            user.password
        );

        if (!validPassword) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password'
            });
        }

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).json({
                    success: false,
                    message: 'Login session failed'
                });
            }

            req.session.user = {
                id: user.id,
                username: user.username
            };

            req.session.save((saveErr) => {
                if (saveErr) {
                    return res.status(500).json({
                        success: false,
                        message: 'Could not save login session'
                    });
                }

                res.json({
                    success: true,
                    message: 'Login successful',
                    user: req.session.user
                });
            });
        });

    } catch (err) {
        console.error('Login error:', err);

        res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
});

app.get('/me', (req, res) => {
    if (!req.session.user) {
        return res.json({
            loggedIn: false
        });
    }

    res.json({
        loggedIn: true,
        user: req.session.user
    });
});

app.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: 'Logout failed'
            });
        }

        res.clearCookie('connect.sid');

        res.json({
            success: true,
            message: 'Logged out successfully'
        });
    });
});

app.use('/students', requireLogin);
app.use('/attendance', requireLogin);
app.use('/marks', requireLogin);
app.use('/activity-logs', requireLogin);
app.use('/dashboard', requireLogin);

app.get('/students', async (req, res) => {
    try {
        const students = await query(
            'SELECT * FROM students ORDER BY id DESC'
        );

        res.json(students);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/students', async (req, res) => {
    try {
        const {
            name,
            course,
            gender,
            email,
            phone,
            address
        } = req.body;

        if (!name?.trim() || !course?.trim()) {
            return res.status(400).json({
                message: 'Name and course are required'
            });
        }

        if (!validGender(gender)) {
            return res.status(400).json({
                message: 'Please select a valid gender'
            });
        }

        const result = await query(
            `INSERT INTO students
            (name, course, gender, email, phone, address)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                course.trim(),
                gender,
                email || null,
                phone || null,
                address || null
            ]
        );

        await logActivity(
            req,
            'Student Added',
            `Added student ${name.trim()} (${gender})`
        );

        res.status(201).json({
            success: true,
            message: 'Student added successfully',
            id: result.insertId
        });

    } catch (err) {
        console.error('Add student error:', err);

        res.status(500).json({
            message: err.message
        });
    }
});

app.put('/students/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const {
            name,
            course,
            gender,
            email,
            phone,
            address
        } = req.body;

        if (!validId(id)) {
            return res.status(400).json({
                message: 'Invalid student ID'
            });
        }

        if (!name?.trim() || !course?.trim()) {
            return res.status(400).json({
                message: 'Name and course are required'
            });
        }

        if (!validGender(gender)) {
            return res.status(400).json({
                message: 'Please select a valid gender'
            });
        }

        const result = await query(
            `UPDATE students
            SET name = ?, course = ?, gender = ?,
                email = ?, phone = ?, address = ?
            WHERE id = ?`,
            [
                name.trim(),
                course.trim(),
                gender,
                email || null,
                phone || null,
                address || null,
                id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        await logActivity(
            req,
            'Student Updated',
            `Updated student ID ${id}`
        );

        res.json({
            success: true,
            message: 'Student updated successfully'
        });

    } catch (err) {
        console.error('Update student error:', err);

        res.status(500).json({
            message: err.message
        });
    }
});

app.delete('/students/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!validId(id)) {
            return res.status(400).json({
                message: 'Invalid student ID'
            });
        }

        const result = await query(
            'DELETE FROM students WHERE id = ?',
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        await logActivity(
            req,
            'Student Deleted',
            `Deleted student ID ${id}`
        );

        res.json({
            success: true,
            message: 'Student deleted successfully'
        });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/students/:id/profile', async (req, res) => {
    try {
        const { id } = req.params;

        if (!validId(id)) {
            return res.status(400).json({
                message: 'Invalid student ID'
            });
        }

        const students = await query(
            `SELECT id, name, course, gender, email, phone, address
            FROM students WHERE id = ?`,
            [id]
        );

        if (students.length === 0) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        res.json(students[0]);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.put('/students/:id/profile', async (req, res) => {
    try {
        const { id } = req.params;

        const {
            name,
            course,
            gender,
            email,
            phone,
            address
        } = req.body;

        if (!validId(id)) {
            return res.status(400).json({
                message: 'Invalid student ID'
            });
        }

        if (!name?.trim() || !course?.trim()) {
            return res.status(400).json({
                message: 'Name and course are required'
            });
        }

        if (!validGender(gender)) {
            return res.status(400).json({
                message: 'Please select a valid gender'
            });
        }

        const result = await query(
            `UPDATE students
            SET name = ?, course = ?, gender = ?,
                email = ?, phone = ?, address = ?
            WHERE id = ?`,
            [
                name.trim(),
                course.trim(),
                gender,
                email || null,
                phone || null,
                address || null,
                id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        await logActivity(
            req,
            'Profile Updated',
            `Updated profile for student ID ${id}`
        );

        res.json({
            success: true,
            message: 'Student profile updated successfully'
        });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/attendance', async (req, res) => {
    try {
        let sql = `
            SELECT
                a.*,
                s.name AS student_name,
                s.course
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            WHERE 1 = 1
        `;

        const params = [];

        if (req.query.studentId) {
            sql += ' AND a.student_id = ?';
            params.push(req.query.studentId);
        }

        if (req.query.date) {
            sql += ' AND a.attendance_date = ?';
            params.push(req.query.date);
        }

        sql += ' ORDER BY a.attendance_date DESC, a.id DESC';

        const records = await query(sql, params);

        res.json(records);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/attendance', async (req, res) => {
    try {
        const studentId =
            req.body.student_id ?? req.body.studentId;

        const date = req.body.date;
        const status = req.body.status;

        if (
            !validId(studentId) ||
            !date ||
            !['Present', 'Absent', 'Late'].includes(status)
        ) {
            return res.status(400).json({
                message: 'Valid student, date and attendance status are required'
            });
        }

        if (!await checkStudent(studentId)) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        const validDate =
            /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            !isNaN(Date.parse(date));

        if (!validDate) {
            return res.status(400).json({
                message: 'Date must be in YYYY-MM-DD format'
            });
        }

        await query(
            `INSERT INTO attendance
            (student_id, attendance_date, status)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE status = VALUES(status)`,
            [studentId, date, status]
        );

        await logActivity(
            req,
            'Attendance Recorded',
            `Student ${studentId}: ${status} on ${date}`
        );

        res.json({
            success: true,
            message: 'Attendance saved successfully'
        });

    } catch (err) {
        console.error('Attendance error:', err);

        res.status(500).json({
            message: err.message
        });
    }
});

app.delete('/attendance/:id', async (req, res) => {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                message: 'Invalid attendance ID'
            });
        }

        const result = await query(
            'DELETE FROM attendance WHERE id = ?',
            [req.params.id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                message: 'Record not found'
            });
        }

        await logActivity(
            req,
            'Attendance Deleted',
            `Deleted attendance record ${req.params.id}`
        );

        res.json({
            success: true,
            message: 'Attendance record deleted'
        });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/attendance/summary', async (req, res) => {
    try {
        const summary = await query(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(status = 'Present'), 0) AS present,
                COALESCE(SUM(status = 'Absent'), 0) AS absent,
                COALESCE(SUM(status = 'Late'), 0) AS late
            FROM attendance
        `);

        res.json(summary[0]);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/marks', async (req, res) => {
    try {
        const records = await query(`
            SELECT
                m.*,
                s.name AS student_name,
                s.course
            FROM marks m
            JOIN students s ON m.student_id = s.id
            ORDER BY m.id DESC
        `);

        const result = records.map(record => {
            const percentage =
                Number(record.marks_obtained) /
                Number(record.total_marks) * 100;

            return {
                ...record,
                percentage: Number(percentage.toFixed(2)),
                grade: calculateGrade(percentage)
            };
        });

        res.json(result);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/marks', async (req, res) => {
    try {
        const studentId =
            req.body.student_id ?? req.body.studentId;

        const subject = req.body.subject;

        const marksObtained =
            req.body.marks_obtained ?? req.body.marksObtained;

        const totalMarks =
            req.body.total_marks ?? req.body.totalMarks;

        const obtained = Number(marksObtained);
        const total = Number(totalMarks);

        if (
            !validId(studentId) ||
            !subject?.trim() ||
            !Number.isFinite(obtained) ||
            !Number.isFinite(total) ||
            total <= 0 ||
            obtained < 0 ||
            obtained > total ||
            total > 999.99
        ) {
            return res.status(400).json({
                message: 'Enter valid student, subject and marks'
            });
        }

        if (!await checkStudent(studentId)) {
            return res.status(404).json({
                message: 'Student not found'
            });
        }

        await query(
            `INSERT INTO marks
            (student_id, subject, marks_obtained, total_marks)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
            marks_obtained = VALUES(marks_obtained),
            total_marks = VALUES(total_marks)`,
            [studentId, subject.trim(), obtained, total]
        );

        await logActivity(
            req,
            'Marks Updated',
            `Marks entered for student ${studentId}, ${subject}`
        );

        res.json({
            success: true,
            message: 'Marks saved successfully',
            percentage: Number(
                (obtained / total * 100).toFixed(2)
            ),
            grade: calculateGrade(obtained / total * 100)
        });

    } catch (err) {
        console.error('Marks error:', err);

        res.status(500).json({
            message: err.message
        });
    }
});

app.delete('/marks/:id', async (req, res) => {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                message: 'Invalid marks ID'
            });
        }

        const result = await query(
            'DELETE FROM marks WHERE id = ?',
            [req.params.id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                message: 'Marks record not found'
            });
        }

        await logActivity(
            req,
            'Marks Deleted',
            `Deleted marks record ${req.params.id}`
        );

        res.json({
            success: true,
            message: 'Marks record deleted'
        });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/activity-logs', async (req, res) => {
    try {
        const logs = await query(`
            SELECT
                id,
                user_id,
                action,
                details,
                details AS description,
                created_at
            FROM activity_logs
            ORDER BY id DESC
            LIMIT 100
        `);

        res.json(logs);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/dashboard/stats', async (req, res) => {
    try {
        const students = await query(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(gender = 'Male'), 0) AS male,
                COALESCE(SUM(gender = 'Female'), 0) AS female
            FROM students
        `);

        const attendance = await query(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(status = 'Present'), 0) AS present,
                COALESCE(SUM(status = 'Absent'), 0) AS absent,
                COALESCE(SUM(status = 'Late'), 0) AS late
            FROM attendance
            WHERE attendance_date = CURDATE()
        `);

        const marks = await query(
            'SELECT COUNT(*) AS total FROM marks'
        );

        res.json({
            totalStudents: Number(students[0].total),
            maleStudents: Number(students[0].male),
            femaleStudents: Number(students[0].female),
            totalAttendance: Number(attendance[0].total),
            presentCount: Number(attendance[0].present),
            present: Number(attendance[0].present),
            absentCount: Number(attendance[0].absent),
            absent: Number(attendance[0].absent),
            late: Number(attendance[0].late),
            totalMarks: Number(marks[0].total),
            totalMarksRecords: Number(marks[0].total)
        });

    } catch (err) {
        console.error('Dashboard statistics error:', err);

        res.status(500).json({
            message: err.message
        });
    }
});

app.use('/api', (req, res) => {
    res.status(404).json({
        message: 'API route not found'
    });
});

async function startServer() {
    try {
        await initializeTables();

        app.listen(PORT, '0.0.0.0', () => {
            console.log('================================');
            console.log('UniTrack - Student Management System');
            console.log(`Server running at http://localhost:${PORT}`);
            console.log(`Mobile access: http://192.168.1.3:${PORT}/login.html`);
            console.log('================================');
        });

    } catch (err) {
        console.error(
            'Database initialization failed:',
            err.message
        );

        process.exit(1);
    }
}

startServer();
