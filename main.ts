import express from 'express';
import mysql, { ResultSetHeader } from 'mysql2/promise';
import dotenv from 'dotenv';
import { title } from 'process';
import { error } from 'console';
import { compileFunction } from 'vm';

// 加载环境变量
dotenv.config();


const app = express()
app.use(express.json())
const port = 3000

// let demos =[
//     {id:1,name:'孙悟空',title:'西游记'},
//     {id:2,name:'吴用',title:'水浒传'},
//     {id:3,name:'赵云',title:'三国演义'},
//     {id:4,name:'林妹妹',tltle:'红楼梦'}
// ]

// let demosId = 5


// 数据库
const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME
};

// 连接数据库
async function getDbConnection() {
  try {
    const connection = await mysql.createConnection(dbConfig);
    console.log(connection, '数据库连接成功');
    return connection;
  } catch (error) {
    console.error('数据库连接失败:', error);
    throw error;
  }
}



// 查询
app.get('/demos', async (req, res) => {
  try {
    const connection = await getDbConnection();
    const [results] = await connection.query("SELECT * FROM express_test.table");
    console.log(results);
    await connection.end();
    res.send(results)
  } catch (err) {
    res.status(500).json({ error: '查询数据失败' });
  }
})

// 添加
app.post('/demos', async (req, res) => {
  const { name, title } = req.body
  if (!name || !title) {
    return res.status(400).json({ error: 'name和title是必填字段' })
  }
  try {
    const connection = await getDbConnection()
    const [result]: [ResultSetHeader, any] = await connection.execute(`INSERT INTO express_test.table (name, title) VALUES (?,?)`, [name, title]);
    const [newDemo] = await connection.execute('SELECT * FROM `table` WHERE id = ?', [result.insertId]);
    return res.status(201).json(newDemo[0]);
  } catch (error) {
    res.status(500).json({ error: '添加数据失败' })
  }
})

// 更新
app.put('/demos/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  const { name, title } = req.body

  if (!name && !title) {
    return res.status(400).json({ error: 'name 或 title至少需要一个字段' })
  }

  try {
    const connection = await getDbConnection()

    // 开始事务
    await connection.beginTransaction();

    // 检查记录是否存在
    const [putDemo] = await connection.execute('SELECT * FROM `table` WHERE id = ?', [id])
    if ((putDemo as any[]).length === 0) {
      return res.status(404).json({ error: ' demo 未找到' })
    }

    // 构建动态SQL
    let sql = 'UPDATE `table` SET ';
    const params: (string | number)[] = [];
    const updates: string[] = [];

    if (name) {
      updates.push('name = ?');
      params.push(name);
    }
    if (title) {
      updates.push('title = ?');
      params.push(title);
    }

    sql += updates.join(', ');
    sql += ' WHERE id = ?';
    params.push(id);

    // 执行更新
    const [result] = await connection.execute<ResultSetHeader>(sql, params);

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: '未找到demo,更新失败' })
    }

    await connection.commit();

    // 获取更新后的记录
    const [updateDemo] = await connection.execute('SELECT * FROM `table` WHERE id = ?', [id]);
    await connection.end();

    return res.status(200).json((updateDemo as any[])[0]);

  } catch (error) {
    console.error('更新错误:', error);
    res.status(500).json({ error: '更新数据失败' })
  }
})

//  删除
app.delete('/demos/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id)
    const connection = await getDbConnection()
    // 先检查一下数据是否存在  如果没有就直接retutn提示
    const [checkResult] = await connection.execute('SELECT * FROM `table` WHERE id = ?', [id])
    if ((checkResult as any[]).length === 0) {
      await connection.end();
      return res.status(404).json({ error: ' demo 未找到' })
    }
    // 删除这条数据检查是否删除成功
    const [result]: [ResultSetHeader, any] = await connection.execute('DELETE FROM `table` WHERE id = ?', [id])
    if (result.affectedRows === 0) {
      await connection.end();
      return res.status(404).json('删除失败，未找到相关数据')
    }
    // 返回删除成功的响应
    const [deleteDemo] = await connection.execute('SELECT * FROM `table` WHERE id = ?', [id])
    await connection.commit();
    await connection.end();
    res.json(deleteDemo[0])
  } catch (error) {
    console.error('更新错误:', error);
    res.status(500).json({ error: '删除数据失败' })
  }
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})