import type { Question } from '../../../contracts';

/**
 * 数据库主线 · 索引与事务的补充题（dbIndexTxQuestions）
 *
 * 和 sites.ts 的分工：
 *   - q-db-idx-1 考「函数包住索引列 → 用不上」；
 *   - q-db-btree-1 考「联合索引里哪条查询三列都能定位」；
 *   - q-db-tx-1 考「并发扣减怎么写才不超卖」。
 * 这一批刻意错开：这里考「索引在、但优化器算完账主动不用」（q-db-index-1）、
 * 「EXPLAIN 的 key_len 读出来用了几层」（q-db-index-2）、「回表与覆盖索引的代价差」
 * （q-db-index-3），以及隔离级别的异常归属（q-db-tx-2）和死锁的真实成因
 * （q-db-tx-3）。
 *
 * 数字都按教学样例造，但内部关系可复算：
 *   - 1,176,000 + 24,000 = 1,200,000，占比 98% / 2%；
 *   - INT NOT NULL 每列 4 字节，key_len 4 / 12 就是「一层 / 三层」；
 *   - 312 × 30B ≈ 9.4KB（一两个索引叶子页），312 × 400B = 124.8KB 的整行数据；
 *   - 1,200,000 行 ÷ 80 行每页 = 15,000 个数据页。
 *
 * 关于 sources：contracts/question.ts 的 Question 里没有这个字段，但补题纪律要求
 * 每题至少一条可查来源。沿用 sites.ts 的做法，用交叉类型挂一个可选 sources
 * （只增不改，仍然可以赋给 Question[]）；若 lead 后续把它并入契约，这里无需改动。
 */
type QuizSource = { label: string; url: string };

type DbIndexTxQuestion = Question & { sources?: QuizSource[] };

export const dbIndexTxQuestions: DbIndexTxQuestion[] = [
  /* ------------------------------------------------------------------ 1 · 索引白建 */
  // 考点：优化器为什么明明看见索引却不用（命中比例高，回表不划算）。
  // 数字来源：status=1 有 1,176,000 行、status=2 有 24,000 行，合计 1,200,000 行；
  // filtered=98.00 与 1,176,000 / 1,200,000 对得上。每页 16KB、每行约 200B → 80 行/页，
  // 1,200,000 / 80 = 15,000 页。和 q-db-idx-1 的区别：那题是写法让索引用不上，这题是
  // 写法没问题、索引也在，优化器算完成本主动放弃。
  {
    id: 'q-db-index-1',
    track: 'db',
    difficulty: 2,
    scenario:
      '订单表 120 万行，`status` 上有索引 `idx_status`。运营说「按状态查都慢」，你 EXPLAIN 了两条只差一个常量值的 SQL：查已支付（status = 1）走全表扫，查已退款（status = 2）却走了索引。表里 status = 1 有 1,176,000 行，status = 2 有 24,000 行。',
    prompt:
      '同一个索引、同样的 SQL 形状，为什么一条用它、一条不用？正确答案必须解释 `possible_keys` 有值而 `key` 是 NULL 这件事。',
    artifact: {
      type: 'explain',
      plain: `mysql> EXPLAIN SELECT * FROM orders WHERE status = 1;
+----+-------------+--------+------------+------+---------------+------+---------+------+---------+----------+-------------+
| id | select_type | table  | partitions | type | possible_keys | key  | key_len | ref  | rows    | filtered | Extra       |
+----+-------------+--------+------------+------+---------------+------+---------+------+---------+----------+-------------+
|  1 | SIMPLE      | orders | NULL       | ALL  | idx_status    | NULL | NULL    | NULL | 1200000 |    98.00 | Using where |
+----+-------------+--------+------------+------+---------------+------+---------+------+---------+----------+-------------+
1 row in set (0.00 sec)

mysql> EXPLAIN SELECT * FROM orders WHERE status = 2;
+----+-------------+--------+------------+------+---------------+------------+---------+-------+-------+----------+-------+
| id | select_type | table  | partitions | type | possible_keys | key        | key_len | ref   | rows  | filtered | Extra |
+----+-------------+--------+------------+------+---------------+------------+---------+-------+-------+----------+-------+
|  1 | SIMPLE      | orders | NULL       | ref  | idx_status    | idx_status | 1       | const | 24000 |   100.00 | NULL  |
+----+-------------+--------+------------+------+---------------+------------+---------+-------+-------+----------+-------+
1 row in set (0.00 sec)`,
      rows: [
        ['id', 'select_type', 'table', 'type', 'possible_keys', 'key', 'rows', 'filtered', 'Extra'],
        ['1', 'SIMPLE', 'orders', 'ALL', 'idx_status', 'NULL', '1200000', '98.00', 'Using where'],
        ['1', 'SIMPLE', 'orders', 'ref', 'idx_status', 'idx_status', '24000', '100.00', 'NULL'],
      ],
    },
    hints: [
      '比较两条的 `rows` 和 `filtered`：1200000 × 98% 正好是 status = 1 的行数。',
      '走二级索引不是免费的——每命中一行都要回聚簇索引取整行，问自己这 117.6 万次回表值不值。',
    ],
    explain: {
      why:
        '两条 SQL 只差一个常量，索引也是同一个，差别全在命中比例。status = 1 占 1,176,000 / 1,200,000 = 98%：走 idx_status 要先把这 117.6 万个索引项读出来，再逐个回聚簇索引取整行——几乎每一行都要回，等于把「顺序扫一遍表」换成「按主键点查 117.6 万次」，随机 IO 反而更多。按每行约 200 字节、每页 16KB 估，全表扫是 80 行一页、约 15,000 页的顺序读，一次 IO 能带回几十行——这两个是估算假设，换成每行 300 字节也只是一万多页，量级不变，仍然远小于 117.6 万次随机点查。优化器拿统计信息把两条路径的代价都算了一遍，结论是全扫更便宜，于是把 idx_status 列进 possible_keys（它看见了）、把 key 留成 NULL（它不用）。看第二条：同一个索引对 status = 2 立刻变成 ref 访问，因为只要回表 24,000 次。所以「加了索引还是慢」有两种完全不同的病：用不上（写法废掉顺序），和用上了不划算（这次查询命中的行太多）。',
      whyNot: [
        {
          key: 'b',
          reason:
            '统计信息过期确实会让优化器误判，但这里没有误判的证据：同一份统计信息下，status = 2 那条准确估出 24,000 行并走了索引，说明基数估得是对的。而且 98% 是真实分布，ANALYZE TABLE 重新采样后还是这个结论——它算出来的仍然是全扫更便宜。',
        },
        {
          key: 'c',
          reason:
            '`status` 是 TINYINT，一个字节，不是长字符串；就算是短字符串索引也完全有效。这条错在把「索引列的数据类型」当成了原因，而 EXPLAIN 里 `key_len = 1` 正说明索引项只有 1 字节、非常紧凑。真正的原因是命中比例，不是类型。',
        },
        {
          key: 'd',
          reason:
            '反证就在下面那一行：同样写 `SELECT *`，status = 2 那条走了 idx_status。`SELECT *` 的代价是「必须回表取整行」，它让索引路径变贵，但不是「不能用索引」。两条的差别是回表次数 117.6 万 vs 2.4 万，不是星号。',
        },
        {
          key: 'e',
          reason:
            '区分度低只是让「命中比例高」更常见，不是判决书。`status` 只有几个不同值，可同一个索引在 status = 2（占 2%）上照样被选中。判断依据是这次查询要回表多少行，不是这一列有几个不同值——把「低基数」当成「索引无效」会让人删掉本来该留的索引。',
        },
      ],
      takeaway:
        '优化器不问「有没有索引」，只问「走索引要回表多少次」。命中比例接近全表时索引会被主动放弃——这不是失效，是算过账。',
    },
    tags: ['db', 'index', 'explain', 'optimizer', 'cost'],
    sources: [
      {
        label: 'MySQL 8.0 Reference Manual · How MySQL Uses Indexes（优化器按代价选择是否使用索引）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/mysql-indexes.html',
      },
      {
        label: 'MySQL 8.0 Reference Manual · EXPLAIN Output Format（type / possible_keys / key / rows / filtered 各列语义）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/explain-output.html',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '优化器按命中比例估代价：status = 1 占 98%，走索引要回表约 117.6 万次，比顺序扫 15,000 页更贵，所以主动放弃索引',
      },
      {
        key: 'b',
        text: '统计信息过期了，执行 `ANALYZE TABLE orders` 之后 status = 1 就会走索引',
      },
      {
        key: 'c',
        text: '`status` 是字符串列，字符串上的索引对长文本无效，所以只能全表扫',
      },
      {
        key: 'd',
        text: '`SELECT *` 要求取所有列，而索引里没有全部列，所以这类查询永远不能用索引',
      },
      {
        key: 'e',
        text: '`status` 的区分度太低，低基数列上的索引在任何查询里都不会生效',
      },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------------ 2 · key_len 读最左前缀 */
  // 考点：用 EXPLAIN 的 key_len 反推「定位用到了第几层」，而不是「列在不在索引里」。
  // 数字来源：三列都是 INT NOT NULL，InnoDB 里定长 INT 每列 4 字节，所以 4 = 一层、
  // 8 = 两层、12 = 三层。a = 1 有 100,000 行（1,000,000 的 10%），其中 b = 2 只占 0.2%，
  // 100,000 × 0.2% = 200 行，与第二条的 rows 对得上。
  {
    id: 'q-db-index-2',
    track: 'db',
    difficulty: 3,
    scenario:
      '事件表 100 万行，建了联合索引 `idx_abc (a, b, c)`，三列都是 `INT NOT NULL`。有人写了 `WHERE a = 1 AND c = 3`，说「a 和 c 都在索引里，两列都用上了」。你 EXPLAIN 了三条查询，`key_len` 分别是 4、12、NULL。a = 1 的行有 100,000 条，其中 b = 2 的只占 0.2%。',
    prompt:
      '`key_len` 这一列到底在说什么？为什么第一条是 4 而不是 8——c 明明也在索引里。',
    artifact: {
      type: 'explain',
      plain: `mysql> EXPLAIN SELECT * FROM events WHERE a = 1 AND c = 3;
+----+-------------+--------+------+---------------+---------+---------+-------+--------+----------+-----------------------+
| id | select_type | table  | type | possible_keys | key     | key_len | ref   | rows   | filtered | Extra                 |
+----+-------------+--------+------+---------------+---------+---------+-------+--------+----------+-----------------------+
|  1 | SIMPLE      | events | ref  | idx_abc       | idx_abc | 4       | const | 100000 |    10.00 | Using index condition |
+----+-------------+--------+------+---------------+---------+---------+-------+--------+----------+-----------------------+

mysql> EXPLAIN SELECT * FROM events WHERE a = 1 AND b = 2 AND c = 3;
+----+-------------+--------+------+---------------+---------+---------+-------+-------------+-------+----------+-------+
| id | select_type | table  | type | possible_keys | key     | key_len | ref         | rows  | filtered | Extra |
+----+-------------+--------+------+---------------+---------+---------+-------+-------------+-------+----------+-------+
|  1 | SIMPLE      | events | ref  | idx_abc       | idx_abc | 12      | const,const | 200   |   100.00 | NULL  |
+----+-------------+--------+------+---------------+---------+---------+-------+-------------+-------+----------+-------+

mysql> EXPLAIN SELECT * FROM events WHERE b = 2;
+----+-------------+--------+------+---------------+------+---------+------+---------+----------+-------------+
| id | select_type | table  | type | possible_keys | key  | key_len | ref  | rows    | filtered | Extra       |
+----+-------------+--------+------+---------------+------+---------+------+---------+----------+-------------+
|  1 | SIMPLE      | events | ALL  | NULL          | NULL | NULL    | NULL | 1000000 |     2.00 | Using where |
+----+-------------+--------+------+---------------+------+---------+------+---------+----------+-------------+`,
      rows: [
        ['查询条件', 'type', 'key', 'key_len', 'rows', 'Extra'],
        ['a = 1 AND c = 3', 'ref', 'idx_abc', '4', '100000', 'Using index condition'],
        ['a = 1 AND b = 2 AND c = 3', 'ref', 'idx_abc', '12', '200', 'NULL'],
        ['b = 2', 'ALL', 'NULL', 'NULL', '1000000', 'Using where'],
      ],
    },
    hints: [
      '三列都是 INT NOT NULL，每列在索引里占 4 字节；先把 4 和 12 换算成「几层」。',
      '再看 `rows`：第一条扫 10 万行，第二条只扫 200 行。`Extra` 里那条 `Using index condition` 说明 c 在索引上做了过滤——过滤和定位不是一回事。',
    ],
    explain: {
      why:
        '`key_len` 是「这条查询在索引上真正用来定位的字节数」。三列都是 `INT NOT NULL`，每列 4 字节，所以 4 = 只用第一层 a，8 = a 和 b，12 = 三层全用。`WHERE a = 1 AND c = 3` 里 c 确实在索引里，但索引的物理顺序是先按 a、a 相同按 b、b 相同才按 c；跳过 b 之后，a = 1 这一大片里 c 的取值散落在各个 b 小块中，没有全局顺序，数据库没法「一次跳到 c = 3 的位置」，只能把 a = 1 的 100,000 条全扫一遍。`Extra` 里的 `Using index condition` 就是这件事的痕迹：c 在索引页上被顺手过滤了，所以少回几次表，但它没有参与定位。第二条三层都等值，`key_len = 12`，候选从 10 万压到 200（200 / 100,000 正好是 0.2%，这两个数都来自 EXPLAIN 的 `rows`）。第三条更彻底：树是按 a 排的，b 在整棵树里无序，`possible_keys` 直接是 NULL，等于没建索引。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`key_len` 的单位就是字节，不存在「比较不用字节」这回事。索引项按列的原值编码存储，用第几层就计几层的字节数；`ref` 列也给了旁证——第一条只有一个 `const`，第二条是 `const,const`，第三个等值条件确实没参与定位。',
        },
        {
          key: 'c',
          reason:
            '如果索引只建了 a 一列，第二条不可能出现 `key_len = 12`。12 正好是三列各 4 字节相加，说明 `idx_abc` 里三列都在。第一条读到 4 不是索引缺列，是这次查询只用上了第一层。',
        },
        {
          key: 'd',
          reason:
            '`key_len` 和字符集没有关系，它统计的是这条查询用到的索引键字节数。这三列是 INT，压根没有字符集；就算是 VARCHAR，`key_len` 也仍然随「用了几列」变化，而不是一个固定值。',
        },
        {
          key: 'e',
          reason:
            '优化器不会「读 4 个字节就停」——索引访问是整条索引项读进来的。`key_len` 是优化器在生成执行计划时宣告的「用哪几层做等值定位」，是计划的一部分，不是运行时读了几个字节。把 4 理解成「省着读」会完全读反这一列。',
        },
      ],
      takeaway:
        '`key_len` 是「定位到第几层」的体检报告：INT NOT NULL 每层 4 字节，12 就是三层全用上。列在索引里不等于列能定位——中间断一层，后面的列只剩过滤。',
    },
    tags: ['db', 'index', 'composite-index', 'explain', 'key_len'],
    sources: [
      {
        label: 'MySQL 8.0 Reference Manual · Multiple-Column Indexes（联合索引按最左列逐层排序）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/multiple-column-indexes.html',
      },
      {
        label: 'MySQL 8.0 Reference Manual · EXPLAIN Output Format（key_len 为使用的索引字节数）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/explain-output.html',
      },
    ],
    kind: 'single',
    options: [
      {
        key: 'a',
        text: '`key_len` 是这次查询用来定位的索引字节数，每列 4 字节：4 表示只用上 a，c 只是被索引顺手过滤，没参与定位',
      },
      {
        key: 'b',
        text: '第一条其实也用上了 c，只是等值比较不走字节，所以 `key_len` 没算进去',
      },
      {
        key: 'c',
        text: '`key_len = 4` 说明 `idx_abc` 实际只建了 a 一列，b 和 c 没进索引',
      },
      {
        key: 'd',
        text: '`key_len` 是字符集长度，跟用了几列无关，第一条是 4 只是因为 a 的字符集更短',
      },
      {
        key: 'e',
        text: '优化器在第一条里只读了 4 个字节就停了，因为 c = 3 能命中的行少，不值得往下读',
      },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------------ 3 · 回表 / 覆盖索引 */
  // 考点：rows 相同不代表代价相同——差别在回表次数，`Using index` 是覆盖索引的收据。
  // 数字来源：user_id = 7 命中 312 行；索引项约 30B（user_id 8 + created_at 5 + 主键 8
  // + 记录头），312 × 30 ≈ 9.4KB，装得进一两个 16KB 叶子页；整行平均 400B，
  // 312 × 400 = 124.8KB。
  {
    id: 'q-db-index-3',
    track: 'db',
    difficulty: 2,
    scenario:
      '订单表上有二级索引 `idx_user_time (user_id, created_at)`，整行平均 400 字节，索引项约 30 字节。同一个用户 user_id = 7 有 312 条订单。两条查询只差 SELECT 的列，`rows` 都是 312，但第二条实测慢了一个数量级；第二条的 `Extra` 是 NULL，第一条是 `Using index`。',
    prompt:
      '`rows` 都是 312，为什么实际代价差那么多？`Using index` 这四个字到底省掉了哪一步？',
    artifact: {
      type: 'explain',
      plain: `mysql> EXPLAIN SELECT created_at FROM orders WHERE user_id = 7;
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------------+
| id | select_type | table  | type | possible_keys  | key           | key_len | ref   | rows | filtered | Extra       |
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------------+
|  1 | SIMPLE      | orders | ref  | idx_user_time  | idx_user_time | 8       | const | 312  |   100.00 | Using index |
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------------+

mysql> EXPLAIN SELECT * FROM orders WHERE user_id = 7;
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------+
| id | select_type | table  | type | possible_keys  | key           | key_len | ref   | rows | filtered | Extra |
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------+
|  1 | SIMPLE      | orders | ref  | idx_user_time  | idx_user_time | 8       | const | 312  |   100.00 | NULL  |
+----+-------------+--------+------+----------------+---------------+---------+-------+------+----------+-------+
2 rows in set (0.00 sec)`,
      rows: [
        ['查询', 'key', 'rows', 'Extra'],
        ['SELECT created_at ... WHERE user_id = 7', 'idx_user_time', '312', 'Using index'],
        ['SELECT * ... WHERE user_id = 7', 'idx_user_time', '312', 'NULL'],
      ],
    },
    hints: [
      '`rows` 估的是「索引里匹配多少条」，它不包含拿到这些行之后还要做多少事。',
      '算一下 312 个索引项（每个约 30B）一共多大，再算 312 行整行（每行 400B）一共多大。',
    ],
    explain: {
      why:
        '两条查询在二级索引上走的路完全一样：user_id = 7 定位到 312 个索引项。区别从这一步开始。第一条要的 created_at 就存在索引叶子里，读完索引直接返回，`Extra = Using index` 就是「覆盖了、没回表」的官方标记。312 个索引项每个约 30 字节，合计约 9.4KB，一两个 16KB 的叶子页就读完了。第二条要整行，而二级索引叶子只存主键，所以必须拿这 312 个主键逐个回聚簇索引取整行——312 次按主键的 B+ 树点查，每次都要下到聚簇索引的叶子层，312 行整行合计 124.8KB，而且这些行未必落在同一页上。`rows` 一模一样，是因为它只估「索引里匹配多少条」，不包含回表这段成本。这也解释了为什么 `SELECT *` 走二级索引的代价约等于两次点查：一次找主键，一次取整行。',
      whyNot: [
        {
          key: 'b',
          reason:
            '两行 `rows` 都是 312，`filtered` 都是 100.00，优化器没有估错。`rows` 是「预计要读多少条索引记录」，两条确实一样；差的是读完之后回不回表，这一列根本不统计。把 `rows` 当总代价，是读 EXPLAIN 最常见的误判。',
        },
        {
          key: 'c',
          reason:
            '`Extra` 里没有 `Using filesort`，而且也不需要排：索引本身按 `(user_id, created_at)` 排序，同一个 user_id 内部 created_at 已经有序，要排序反而能用索引顺序直接取。慢的原因是回表，不是排序。',
        },
        {
          key: 'd',
          reason:
            '两条查询打的是同一张表、同一个索引、同一时刻，buffer pool 里该在的页都在。缓存能解释「第一次慢第二次快」，解释不了「同一次对比里第二条稳定慢一个量级」——第二条多出来的动作是每次都有的回表，不是冷缓存。',
        },
        {
          key: 'e',
          reason:
            '`rows` 相同只说明「索引里匹配的条数相同」，不代表代价相同。索引访问只是第一步，取到主键之后还要不要回聚簇索引、回多少次，才是这两条的分水岭。把 `rows` 当唯一指标，会得出「覆盖索引没用」的错误结论。',
        },
      ],
      takeaway:
        '`Using index` 是「不用回表」的收据；`SELECT *` 会把一次覆盖索引扫描变成 312 次回表点查。要的列越少，越可能白拿。',
    },
    tags: ['db', 'index', 'covering-index', 'explain', 'innodb'],
    sources: [
      {
        label: 'MySQL 8.0 Reference Manual · Clustered and Secondary Indexes（二级索引叶子存主键，取整行需回表）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/innodb-index-types.html',
      },
      {
        label: 'MySQL 8.0 Reference Manual · EXPLAIN Output Format（Extra 为 Using index 表示覆盖索引）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/explain-output.html',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '第二条要回表：先拿到 312 个主键，再逐个回聚簇索引取整行，多出 312 次随机点查；第一条 `Using index` 说明 created_at 就在索引里，不用回表',
      },
      {
        key: 'b',
        text: '第二条的 `rows` 估错了，实际扫的行远不止 312，所以慢',
      },
      {
        key: 'c',
        text: '第二条多了一次排序（filesort），因为 `SELECT *` 打乱了索引顺序',
      },
      {
        key: 'd',
        text: '第一条命中了 buffer pool 缓存，第二条没有，冷热缓存造成了这个差距',
      },
      {
        key: 'e',
        text: '两条其实一样快，`rows` 相同就代表代价相同，实测差距是测量误差',
      },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------------ 4 · 隔离级别挡什么 */
  // 考点：三种异常各自由哪个级别挡住；把「不可重复读」误叫「脏读」是最常见的错。
  // 场景是 READ COMMITTED 下两个会话的真实时序：B 每次修改都 COMMIT 了，
  // 所以 A 读到的都是已提交版本 —— 这正好把脏读排除掉。12 → 13 是插了一行。
  {
    id: 'q-db-tx-2',
    track: 'db',
    difficulty: 3,
    scenario:
      '账户表用 InnoDB，会话 A 显式设成 READ COMMITTED 后开了一个事务，中间会话 B 改了余额又插了一行，两次都提交了。A 在同一个事务里读到了两个「变化」，运维问你这分别叫什么、换成别的级别还会不会发生。',
    prompt:
      '下面哪些说法成立？注意 B 的两次修改在 A 对应读取之前都已经 COMMIT——这个事实决定了第一个变化该叫什么名字。',
    artifact: {
      type: 'schema',
      sql: `-- 会话 A（session 1）
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN;
SELECT balance FROM account WHERE id = 1;
-- 结果: 100

-- 会话 B（session 2）
BEGIN;
UPDATE account SET balance = 80 WHERE id = 1;
COMMIT;

-- 回到会话 A，事务还没提交
SELECT balance FROM account WHERE id = 1;
-- 结果: 80          ← 同一事务里，同一行变了
SELECT COUNT(*) FROM account WHERE branch_id = 7;
-- 结果: 12

-- 会话 B 再插一行并提交
BEGIN;
INSERT INTO account (id, branch_id, balance) VALUES (9001, 7, 0);
COMMIT;

-- 回到会话 A，仍在同一个事务里
SELECT COUNT(*) FROM account WHERE branch_id = 7;
-- 结果: 13          ← 同一个范围里，行数变了
COMMIT;`,
    },
    hints: [
      '先分清两件事：变的是「同一行的值」还是「同一范围的行数」。',
      '再看 B 的 COMMIT 位置——脏读的定义要求读到「未提交」的数据。',
      '最后想 InnoDB 的 REPEATABLE READ 是怎么做到的：整个事务共用一个快照，还是每条语句取新快照？',
    ],
    explain: {
      why:
        'READ COMMITTED 的实现是「每条语句开始时取一次新快照」，所以 A 的第二次 SELECT 是在 B 提交之后重新取快照的，看到 80 完全合法。同一事务内同一行的值变了，这叫**不可重复读**；如果换成人话：你还没读完，别人把这一行改了并提交了。第二次 COUNT 从 12 变 13 是**幻读**：同一范围里多出一行，第一次没看到、第二次看到了。换到 InnoDB 的 REPEATABLE READ，整个事务共用第一次读建立的那个快照，普通 SELECT 是快照读，两次都会停在 100 和 12，所以不可重复读不会出现；幻读在 SQL 标准里 RR 是允许的，InnoDB 靠 next-key 锁（锁住索引记录之间的空隙）让当前读也插不进来，实测才基本没有——这是实现的功劳，不是 RR 这个名字自带的能力。',
      whyNot: [
        {
          key: 'c',
          reason:
            '脏读的定义是「读到别人还没提交的修改」，一旦对方回滚，你手里这份数据就从来没存在过。这个时序里 B 的 UPDATE 在 A 第二次读之前已经 COMMIT，A 读到的是已提交版本，所以它是不可重复读，不是脏读。两者的分界线就是那个 COMMIT——把「读到了新值」直接叫脏读，是把两个级别要防的东西混成一个。',
        },
        {
          key: 'd',
          reason:
            'SERIALIZABLE 确实能让这两个现象都消失，但代价不是「多占一点内存」：它让普通读也加共享锁，读写开始互相排队，并发直接掉下来（正文那句「隔离级别越高并发越差」说的就是这个）。用内存换隔离是错的账——锁等的是彼此，不是缓存。',
        },
        {
          key: 'e',
          reason:
            '幻读和聚合函数没有关系。把 `COUNT(*)` 换成 `SELECT * FROM account WHERE branch_id = 7`，A 第二次照样会多看到 9001 这一行——变的是结果集的行数，不是 COUNT 的算法。防幻读要锁住「行与行之间的空隙」，换查询写法绕不过去。',
        },
      ],
      takeaway:
        '脏读看「有没有提交」，不可重复读看「同一行的值」，幻读看「同一范围的行数」。RC 每条语句一个新快照，RR 全事务共用一个快照。',
    },
    tags: ['db', 'transaction', 'isolation', 'mvcc', 'innodb'],
    sources: [
      {
        label: 'MySQL 8.0 Reference Manual · Transaction Isolation Levels（四个级别与脏读/不可重复读/幻读的对应表）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/innodb-transaction-isolation-levels.html',
      },
      {
        label: 'PostgreSQL Documentation · Transaction Isolation（SQL 标准下各隔离级别允许的异常）',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
      },
    ],
    kind: 'multi',
    options: [
      {
        key: 'a',
        text: '100 → 80 是不可重复读：同一事务内同一行的值变了，READ COMMITTED 允许它发生；InnoDB 的 REPEATABLE READ 在普通快照读下不会看到',
      },
      {
        key: 'b',
        text: '12 → 13 是幻读：同一范围的行数变了；SQL 标准允许 REPEATABLE READ 出现幻读，InnoDB 用 next-key 锁在当前读时基本消除',
      },
      {
        key: 'c',
        text: '100 → 80 是脏读：A 读到了 B 修改后的值，只要不是自己改的都算脏读',
      },
      {
        key: 'd',
        text: '把级别提到 SERIALIZABLE 这两个现象都不会出现，代价只是多占一点内存',
      },
      {
        key: 'e',
        text: '幻读只会出现在 `COUNT(*)` 这类聚合查询里；改成 `SELECT *` 逐行取就不会有幻读',
      },
    ],
    answer: ['a', 'b'],
  },

  /* ------------------------------------------------------------------ 5 · 死锁成因 */
  // 考点：死锁是「相反顺序拿同一批锁」形成的等待环，InnoDB 检测到就回滚一方；
  // 1213 与 1205 的区别、以及 MVCC 快照读为什么不参与这个环。
  // 报错原文按 MySQL 8.0 的真实格式写；INNODB STATUS 里库名表名的反引号为可读性省略。
  {
    id: 'q-db-tx-3',
    track: 'db',
    difficulty: 3,
    scenario:
      '转账接口偶发失败，日志里躺着一条 MySQL 报错。你把两个会话的 SQL 按时间排出来，又从 `SHOW ENGINE INNODB STATUS` 里捞到了最近的死锁段。两个事务操作的是同两行，`WHERE` 都走主键。',
    prompt:
      '这条 1213 是谁造成的、为什么是它而不是别人被回滚？顺便说清：为什么把其中一条语句换成普通 SELECT，这个环就转不起来了。',
    artifact: {
      type: 'schema',
      sql: `-- 会话 A
BEGIN;
UPDATE account SET balance = balance - 100 WHERE id = 1;   -- 持有 id=1 的 X 行锁

-- 会话 B
BEGIN;
UPDATE account SET balance = balance - 100 WHERE id = 2;   -- 持有 id=2 的 X 行锁

-- 会话 A
UPDATE account SET balance = balance + 100 WHERE id = 2;   -- 等 B 释放 id=2
-- 会话 B
UPDATE account SET balance = balance + 100 WHERE id = 1;   -- 等 A 释放 id=1

-- 其中一方立刻收到：
ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction

-- SHOW ENGINE INNODB STATUS 的对应片段：
------------------------
LATEST DETECTED DEADLOCK
------------------------
*** (1) TRANSACTION:
TRANSACTION 4218, ACTIVE 3 sec starting index read
mysql tables in use 1, locked 1
LOCK WAIT 3 lock struct(s), heap size 1128, 2 row lock(s)
*** (1) HOLDS THE LOCK(S):
RECORD LOCKS space id 2 page no 4 n bits 72 index PRIMARY of table shop.account
trx id 4218 lock_mode X locks rec but not gap
*** (1) WAITING FOR THIS LOCK TO BE GRANTED:
RECORD LOCKS space id 2 page no 5 n bits 72 index PRIMARY of table shop.account
trx id 4218 lock_mode X locks rec but not gap waiting
*** (2) TRANSACTION:
TRANSACTION 4219, ACTIVE 3 sec starting index read
mysql tables in use 1, locked 1
LOCK WAIT 3 lock struct(s), heap size 1128, 2 row lock(s)
*** (2) HOLDS THE LOCK(S):
RECORD LOCKS space id 2 page no 5 n bits 72 index PRIMARY of table shop.account
trx id 4219 lock_mode X locks rec but not gap
*** (2) WAITING FOR THIS LOCK TO BE GRANTED:
RECORD LOCKS space id 2 page no 4 n bits 72 index PRIMARY of table shop.account
trx id 4219 lock_mode X locks rec but not gap waiting
*** WE ROLL BACK TRANSACTION (2)`,
    },
    hints: [
      '把两个事务的「已持有」和「正在等」并排画出来，看有没有形成一个圈。',
      '看 `lock_mode X locks rec but not gap`：锁的是记录本身还是整张表？',
      '区分 1213 和 1205——一个是检测到环，一个是等锁等到超时。',
    ],
    explain: {
      why:
        'A 先锁 id = 1，B 先锁 id = 2，然后 A 去要 id = 2、B 去要 id = 1：A 持有的正是 B 在等的，B 持有的正是 A 在等的，等待关系连成一个环，谁都前进不了。InnoDB 维护一张等待图，检测到环就挑一个事务整个回滚、向它抛 1213，给另一方让路。挑谁不是随机的：先比权重（这个事务改了多少行、持了多少把锁），权重小的回滚代价低、优先被牺牲；本例两个事务各改两行、各持两把锁，权重一样，于是按 InnoDB 固定的仲裁规则定下一个——日志里 `WE ROLL BACK TRANSACTION (2)` 就是仲裁结果。对你的代码来说谁被挑中并不重要：环一旦形成，两个事务里必有一个要死。所以这不是数据库坏了，是它按设计做的牺牲：必须回滚一整个事务（不是回滚最后那条语句），否则被扣的钱和没加上的钱会对不上。应用侧唯一正确的反应是把整个事务重做一遍，并且保证重做时加锁顺序一致。再看那个「如果换成 SELECT」：普通 SELECT 在 InnoDB 里是快照读，顺着 undo 版本链读，不加任何行锁，A 根本不会持有 id = 1 的锁，环就少了一条边——死锁只发生在两个当前读/写之间。`lock_mode X locks rec but not gap` 也说明这里锁的是两条具体记录，范围很小，成因纯粹是顺序相反，不是锁范围太大。',
      whyNot: [
        {
          key: 'b',
          reason:
            '报错里 InnoDB 已经完整识别了双方、列出了各自持有的锁和正在等的锁，并且主动回滚了事务 (2)——这是锁管理器的正常动作，不是泄漏。重启实例会丢掉所有连接和在跑的事务，而下一个相反顺序的请求还会立刻复现同一个环。',
        },
        {
          key: 'c',
          reason:
            '本例 `WHERE id = 1` / `id = 2` 走 PRIMARY，锁的是两条记录，`locks rec but not gap` 写得很清楚，没有表锁。无索引的 UPDATE 确实会锁住扫描过的所有行、冲突面大得多，那是另一个真实成因；但这条报错里的索引和锁模式都排除了它——不要把所有死锁都归给「没建索引」。',
        },
        {
          key: 'd',
          reason:
            '隔离级别不改变「两个人按相反顺序拿锁会成环」这件事。SERIALIZABLE 让普通读也加共享锁，参与冲突的事务更多，死锁只会更容易发生，不会消失。级别解决的是「能看到什么」，不是「按什么顺序拿锁」。',
        },
        {
          key: 'e',
          reason:
            '1205 的原文是 `Lock wait timeout exceeded; try restarting transaction`，是单向等待熬到 `innodb_lock_wait_timeout`；1213 是检测到环后立刻回滚，根本不用等超时。所以调大 timeout 对这条报错无效——它压根不是等出来的。',
        },
      ],
      takeaway:
        '死锁不是 bug，是两个事务按相反顺序拿同一批锁。固定加锁顺序（比如都按 id 升序）比调大超时有用；普通 SELECT 走快照读不加锁，不参与这个环。',
    },
    tags: ['db', 'transaction', 'deadlock', 'innodb', 'locking'],
    sources: [
      {
        label: 'MySQL 8.0 Reference Manual · Deadlocks in InnoDB（等待图检测与回滚权重较小的事务）',
        url: 'https://dev.mysql.com/doc/refman/8.0/en/innodb-deadlocks.html',
      },
      {
        label: 'MySQL 8.0 Reference Manual · Server Error Reference（ER_LOCK_DEADLOCK 1213 与 ER_LOCK_WAIT_TIMEOUT 1205）',
        url: 'https://dev.mysql.com/doc/mysql-errors/8.0/en/server-error-reference.html',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '两个事务按相反顺序请求两把行锁，各自持有对方要的那把，形成等待环；InnoDB 检测到环后回滚其中一个，应用应把整个事务重试',
      },
      {
        key: 'b',
        text: 'InnoDB 出现了锁泄漏，只能重启数据库实例才能清掉这两把锁',
      },
      {
        key: 'c',
        text: '两个 UPDATE 都没走索引，行锁被升级成表锁，所以互相卡死',
      },
      {
        key: 'd',
        text: '隔离级别设得太低，把它调到 SERIALIZABLE 就不会再出现死锁',
      },
      {
        key: 'e',
        text: '这是长事务等锁超时（1205），调大 `innodb_lock_wait_timeout` 就能避免',
      },
    ],
    answer: ['a'],
  },
];
