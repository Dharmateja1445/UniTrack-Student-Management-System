
const mysql = require('mysql2');

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'dharmateja@1986',
    database: 'student_management',
    port: 3306,
    ssl: undefined,
    allowPublicKeyRetrieval: true
});

db.connect((err) => {
    if (err) {
        console.error('MySQL Connection Failed:', err.message);
        return;
    }

    console.log('MySQL Connected Successfully!');
});

module.exports = db;
