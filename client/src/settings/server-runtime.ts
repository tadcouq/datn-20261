// Prevent environment changes during requests, token rotation and queue processing.
let activeOperations = 0;
let switching = false;
export async function withServerOperation<T>(operation: () => Promise<T>): Promise<T> {
  if (switching) throw new Error('Đang đổi máy chủ. Vui lòng thử lại.');
  activeOperations += 1;
  try { return await operation(); } finally { activeOperations -= 1; }
}
export async function withServerSwitch<T>(operation: () => Promise<T>): Promise<T> {
  if (switching || activeOperations) throw new Error('Đang kết nối hoặc đồng bộ. Hãy đợi hoàn tất rồi đổi máy chủ.');
  switching = true;
  try { return await operation(); } finally { switching = false; }
}
