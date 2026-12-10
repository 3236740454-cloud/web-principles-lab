import { Link } from 'react-router-dom';

/** 404 单独抽出来：路由匹配失败和"track 名写错"都要用它。 */
export function NotFound() {
  return (
    <div className="page-missing">
      <h1 className="page-title">这一页不存在</h1>
      <p className="page-lede">地址可能是手敲错了，或者这一节还没写。</p>
      <Link to="/" className="text-link">
        ← 回首页
      </Link>
    </div>
  );
}
