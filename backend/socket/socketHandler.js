const socketHandler = (io) => {
  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    // Join a room (kitchen, admin, customer)
    socket.on("join-room", (room) => {
      socket.join(room);
      console.log(`Socket ${socket.id} joined room: ${room}`);
    });

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });
};

module.exports = socketHandler;