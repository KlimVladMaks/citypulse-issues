const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(path.join(__dirname, 'issues.db'), (err) => {
  if (err) {
    console.error('Ошибка подключения к БД:', err.message);
  } else {
    console.log('Подключено к SQLite базе данных');
  }
});

db.run(`
  CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    address TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Новая'
  )
`, (err) => {
  if (err) {
    console.error('Ошибка создания таблицы:', err.message);
  } else {
    db.get(`SELECT COUNT(*) AS count FROM issues`, (err, row) => {
      if (err) {
        console.error('Ошибка подсчёта записей:', err.message);
        return;
      }
      if (row.count === 0) {
        const sampleIssues = [
          ['Выбоина на дороге', 'ул. Ленина, 10', 'Глубокая яма возле остановки', 'Новая'],
          ['Неработающий фонарь', 'пр. Мира, 5', 'Третий фонарь справа не горит', 'В работе']
        ];
        const stmt = db.prepare(`INSERT INTO issues (type, address, description, status) VALUES (?, ?, ?, ?)`);
        sampleIssues.forEach(issue => stmt.run(issue, (err) => {
          if (err) console.error('Ошибка вставки примера:', err.message);
        }));
        stmt.finalize();
        console.log('Добавлены примеры обращений');
      }
    });
  }
});

// GET all issues
app.get('/api/issues', (req, res) => {
  db.all(`SELECT * FROM issues ORDER BY id DESC`, (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Ошибка получения данных' });
    }
    res.json(rows);
  });
});

// POST new issue
app.post('/api/issues', (req, res) => {
  const { type, address, description } = req.body;
  if (!type || !address) {
    return res.status(400).json({ error: 'Тип и адрес обязательны' });
  }
  const stmt = db.prepare(`INSERT INTO issues (type, address, description, status) VALUES (?, ?, ?, 'Новая')`);
  stmt.run(type, address, description || '', function(err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Ошибка сохранения' });
    }
    db.get(`SELECT * FROM issues WHERE id = ?`, this.lastID, (err, row) => {
      if (err) {
        return res.status(500).json({ error: 'Ошибка получения созданной записи' });
      }
      res.status(201).json(row);
    });
  });
  stmt.finalize();
});

// PATCH update status
app.patch('/api/issues/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { status } = req.body;
  if (!status || !['Новая', 'В работе', 'Решена'].includes(status)) {
    return res.status(400).json({ error: 'Некорректный статус' });
  }
  db.run(`UPDATE issues SET status = ? WHERE id = ?`, [status, id], function(err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Ошибка обновления' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Обращение не найдено' });
    }
    db.get(`SELECT * FROM issues WHERE id = ?`, id, (err, row) => {
      if (err) {
        return res.status(500).json({ error: 'Ошибка получения обновлённой записи' });
      }
      res.json(row);
    });
  });
});

// DELETE issue
app.delete('/api/issues/:id', (req, res) => {
  const id = parseInt(req.params.id);
  db.run(`DELETE FROM issues WHERE id = ?`, id, function(err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Ошибка удаления' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Обращение не найдено' });
    }
    res.status(204).send(); // No content
  });
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});
