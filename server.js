const express    = require('express');
const path       = require('path');
require('./db/setup');                       // create tables on startup
const gitRouter  = require('./routes/git');
const apiRouter  = require('./routes/api');
const authRouter   = require('./routes/auth');
const browseRouter = require('./routes/browse');
const issuesRouter = require('./routes/issues');
const pullsRouter  = require('./routes/pulls');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'CodeNest is running' });
});

app.use('/repos', gitRouter);
app.use('/auth',  authRouter);
app.use('/api',   apiRouter);
app.use('/api',   browseRouter);
app.use('/api/repos/:repoName/issues', issuesRouter);
app.use('/api/repos/:repoName/pulls',  pullsRouter);

app.listen(PORT, () => {
  console.log(`CodeNest server running at http://localhost:${PORT}`);
});
