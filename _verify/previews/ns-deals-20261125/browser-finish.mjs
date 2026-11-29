const task = await taskSpace(3);
await task.finish({ keep: [] });
console.log(JSON.stringify({ taskSpaceId: task.spaceId, finished: true }));
