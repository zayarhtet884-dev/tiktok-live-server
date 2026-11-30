const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const tiktokConnector = require('tiktok-live-connector');

const LiveConnection = tiktokConnector.TikTokLiveConnection || tiktokConnector.WebcastPushConnection;
const SignConfig = tiktokConnector.SignConfig;

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.get('/', (req, res) => {
  res.send('Myanmar Shrine TikTok Live Server is running!');
});

function extractUser(data) {
  const u = data.user || data;
  const userId = String(u.userId || u.uniqueId || data.userId || data.uniqueId || u.nickname || '');
  const username = u.nickname || u.uniqueId || data.nickname || data.uniqueId || 'ဧည့်သည်';
  let avatar = u.profilePictureUrl || data.profilePictureUrl || '';
  if (!avatar && u.avatarThumb && Array.isArray(u.avatarThumb.urlList) && u.avatarThumb.urlList.length > 0) {
    avatar = u.avatarThumb.urlList[0];
  }
  return { userId, username, avatar };
}

io.on('connection', (socket) => {
  let tiktokConnection = null;

  socket.on('joinRoom', async (payload) => {
    const rawUsername = typeof payload === 'string' ? payload : (payload && payload.username);
    const apiKey = typeof payload === 'object' && payload ? (payload.apiKey || '').trim() : '';

    const username = (rawUsername || '').replace(/^@/, '').trim().toLowerCase();
    if (!username) return;

    if (tiktokConnection) {
      try { tiktokConnection.disconnect(); } catch (e) {}
    }

    if (SignConfig && apiKey) {
      SignConfig.apiKey = apiKey;
    }

    const options = {
      processInitialData: false,
      enableExtendedGiftInfo: false
    };
    if (apiKey) {
      options.signApiKey = apiKey;
    }

    tiktokConnection = new LiveConnection(username, options);

    try {
      await tiktokConnection.connect();
      socket.emit('connected', { username });
    } catch (err) {
      const detail = err && err.message ? err.message : String(err);
      socket.emit('tiktokError', `ချိတ်မရပါ (@${username}): ${detail}`);
      return;
    }

    tiktokConnection.on('member', (data) => {
      socket.emit('member', extractUser(data));
    });

    tiktokConnection.on('like', (data) => {
      socket.emit('like', extractUser(data));
    });

    tiktokConnection.on('chat', (data) => {
      const user = extractUser(data);
      socket.emit('chat', {
        ...user,
        comment: data.comment || ''
      });
    });

    tiktokConnection.on('gift', (data) => {
      const giftType = data.giftType !== undefined ? data.giftType : (data.gift && data.gift.giftType);
      if (giftType === 1 && !data.repeatEnd) return;
      const user = extractUser(data);
      const giftName = (data.gift && data.gift.name) || data.giftName || 'လက်ဆောင်';
      const count = data.repeatCount || (data.gift && data.gift.repeatCount) || 1;
      socket.emit('gift', {
        ...user,
        giftName,
        count
      });
    });

    // Viewer leave / social exit detection
    tiktokConnection.on('social', (data) => {
      const action = (data.displayType || data.label || '').toLowerCase();
      if (action.includes('leave') || action.includes('left')) {
        socket.emit('memberLeave', extractUser(data));
      }
    });

    tiktokConnection.on('roomUser', (data) => {
      if (data && typeof data.viewerCount === 'number') {
        socket.emit('viewerCount', data.viewerCount);
      }
    });
  });

  socket.on('disconnect', () => {
    if (tiktokConnection) {
      try { tiktokConnection.disconnect(); } catch (e) {}
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
