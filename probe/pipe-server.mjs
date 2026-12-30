import net from 'node:net';
// As the channel of the hub: answers a line, and then the process ends.
const server = net.createServer((socket) => {
  socket.on('error', () => socket.destroy());
  socket.on('data', () => { socket.write('{"a":1}\n'); socket.end(); });
});
server.listen(process.argv[2], () => {
  process.stdout.write('up\n');
  setTimeout(() => process.exit(0), 20 + Math.random() * 60);
});
