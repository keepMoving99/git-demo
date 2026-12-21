// 临时测试脚本：验证线上 API 是否可达，完成后可删除
const API = 'https://tasks.keepmoving88.asia'

async function test() {
  console.log('测试 API:', API)
  try {
    const r = await fetch(API + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrongpassword' }),
    })
    const text = await r.text()
    console.log('HTTP', r.status, text.slice(0, 200))
  } catch (e) {
    console.error('网络错误:', e.message)
  }
}

test()
