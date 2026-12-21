const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, 'public')));
const rooms = new Map();
function code(){ return Math.random().toString(36).slice(2,7).toUpperCase(); }
io.on('connection', socket => {
  socket.on('createRoom', ({name}) => {
    let id; do { id=code(); } while(rooms.has(id));
    rooms.set(id,{players:{}, started:false});
    join(socket,id,name || 'Krishna');
  });
  socket.on('joinRoom', ({room,name}) => {
    const id=String(room||'').trim().toUpperCase();
    if(!rooms.has(id)){ socket.emit('notice','Room not found. Check the code.'); return; }
    if(Object.keys(rooms.get(id).players).length>=2){ socket.emit('notice','This room already has two players.'); return; }
    join(socket,id,name || 'Poojitha');
  });
  function join(s,id,name){
    const r=rooms.get(id); const role=Object.keys(r.players).length===0?'krishna':'poojitha';
    r.players[s.id]={id:s.id,name,role,x:role==='krishna'?90:150,y:330};
    s.join(id); s.data.room=id; s.data.role=role;
    s.emit('joined',{room:id,role,players:Object.values(r.players)});
    io.to(id).emit('state',Object.values(r.players));
  }
  socket.on('move',pos=>{
    const id=socket.data.room; if(!id||!rooms.has(id))return;
    const p=rooms.get(id).players[socket.id]; if(!p)return;
    p.x=Math.max(10,Math.min(680,Number(pos.x)||p.x)); p.y=Math.max(40,Math.min(350,Number(pos.y)||p.y));
    io.to(id).emit('state',Object.values(rooms.get(id).players));
  });
  socket.on('disconnect',()=>{ const id=socket.data.room; if(id&&rooms.has(id)){ const r=rooms.get(id); delete r.players[socket.id]; io.to(id).emit('state',Object.values(r.players)); if(!Object.keys(r.players).length)rooms.delete(id); }});
});
const port=process.env.PORT||3000; server.listen(port,'0.0.0.0',()=>console.log('Threads of Us running on '+port));
