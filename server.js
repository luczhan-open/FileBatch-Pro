const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3002;
const WORK_DIR = path.join(__dirname, 'workspace');

if (!fs.existsSync(WORK_DIR)) fs.mkdirSync(WORK_DIR, { recursive: true });

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '100mb' }));

// List files in workspace
app.get('/api/files', (req, res) => {
  try {
    const files = fs.readdirSync(WORK_DIR).filter(f => {
      const p = path.join(WORK_DIR, f);
      return fs.statSync(p).isFile();
    }).map(f => {
      const stat = fs.statSync(path.join(WORK_DIR, f));
      return { name: f, size: stat.size, time: stat.mtime.toISOString(), ext: path.extname(f) };
    });
    res.json({ files });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Rename files (bulk)
app.post('/api/rename', (req, res) => {
  try {
    const { pattern, replacement, prefix, suffix, counter } = req.body;
    const files = fs.readdirSync(WORK_DIR).filter(f => {
      const p = path.join(WORK_DIR, f);
      return fs.statSync(p).isFile();
    });

    const results = [];
    files.forEach((f, i) => {
      let newName = f;
      if (pattern && replacement !== undefined) {
        newName = newName.replace(new RegExp(pattern, 'g'), replacement);
      }
      if (prefix) newName = prefix + newName;
      if (suffix) {
        const dot = newName.lastIndexOf('.');
        if (dot >= 0) newName = newName.slice(0, dot) + suffix + newName.slice(dot);
        else newName = newName + suffix;
      }
      if (counter !== undefined && counter !== '') {
        const dot = newName.lastIndexOf('.');
        const ext = dot >= 0 ? newName.slice(dot) : '';
        const base = dot >= 0 ? newName.slice(0, dot) : newName;
        const num = String(i + 1).padStart(3, '0');
        newName = counter.replace('{n}', num) + ext;
      }
      if (newName !== f && newName.trim()) {
        fs.renameSync(path.join(WORK_DIR, f), path.join(WORK_DIR, newName));
        results.push({ from: f, to: newName });
      }
    });

    res.json({ success: true, renamed: results.length, results });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Upload files
const multer = require('multer');
const upload = multer({ dest: WORK_DIR });
app.post('/api/upload', upload.array('files', 50), (req, res) => {
  if (!req.files) return res.json({ success: false, count: 0 });
  req.files.forEach(f => {
    const dest = path.join(WORK_DIR, f.originalname);
    fs.renameSync(f.path, dest);
  });
  res.json({ success: true, count: req.files.length });
});

// Delete files
app.post('/api/delete', (req, res) => {
  try {
    const { files } = req.body;
    files.forEach(f => {
      const p = path.join(WORK_DIR, f);
      if (fs.existsSync(p) && fs.statSync(p).isFile()) fs.unlinkSync(p);
    });
    res.json({ success: true, deleted: files.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Download file
app.get('/api/download/:name', (req, res) => {
  const p = path.join(WORK_DIR, req.params.name);
  if (fs.existsSync(p)) res.download(p);
  else res.status(404).json({ error: 'File not found' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`FileBatch Pro running at http://localhost:${PORT}`);
});
