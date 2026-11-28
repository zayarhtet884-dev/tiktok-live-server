const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { WebcastPushConnection } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.get('/', (req, res) => {
  res.send('Myanmar Shrine TikTok Live Server is running!');
});

io.on('connection', (socket) => {
  let tiktokConnection = null;

  socket.on('joinRoom', async (rawUsername) => {
    const username = (rawUsername || '').replace(/^@/, '').trim();
    if (!username) return;

    if (tiktokConnection) {
      try { tiktokConnection.disconnect(); } catch (e) {}
    }

    tiktokConnection = new WebcastPushConnection(username, {
      processInitialData: false,
      enableExtendedGiftInfo: true
    });

    try {
      await tiktokConnection.connect();
      socket.emit('connected', { username });
    } catch (err) {
      socket.emit('tiktokError', 'Live မလွှင့်ရသေးပါ (သို့) Username မှားနေပါသည်');
      return;
    }

    tiktokConnection.on('member', (data) => {
      socket.emit('member', {
        username: data.nickname || data.uniqueId,
        avatar: data.profilePictureUrl || ''
      });
    });

    tiktokConnection.on('like', (data) => {
      socket.emit('like', {
        username: data.nickname || data.uniqueId,
        avatar: data.profilePictureUrl || ''
      });
    });

    tiktokConnection.on('chat', (data) => {
      socket.emit('chat', {
        username: data.nickname || data.uniqueId,
        comment: data.comment,
        avatar: data.profilePictureUrl || ''
      });
    });

    tiktokConnection.on('gift', (data) => {
      if (data.giftType === 1 && !data.repeatEnd) return;
      socket.emit('gift', {
        username: data.nickname || data.uniqueId,
        giftName: data.giftName || 'လက်ဆောင်',
        count: data.repeatCount || 1,
        avatar: data.profilePictureUrl || ''
      });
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
