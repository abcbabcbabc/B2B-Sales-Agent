import { Layout, Menu } from 'antd'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import DraftReviewPage from './pages/DraftReviewPage'
import LeadListPage from './pages/LeadListPage'

const { Header, Content } = Layout

const MENU_ITEMS = [
  { key: '/', label: <Link to="/">线索列表</Link> },
  { key: '/review', label: <Link to="/review">草稿审核</Link> },
]

/** 根组件：顶部导航 + 页面路由 */
export default function App() {
  const location = useLocation()

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <div
          style={{
            color: '#fff',
            fontWeight: 600,
            fontSize: 16,
            whiteSpace: 'nowrap',
          }}
        >
          B2B 销售线索转化 Agent
        </div>
        <Menu
          theme="dark"
          mode="horizontal"
          selectedKeys={[location.pathname]}
          items={MENU_ITEMS}
          style={{ flex: 1, minWidth: 0 }}
        />
      </Header>

      <Content
        style={{ width: '100%', maxWidth: 1100, margin: '0 auto', padding: '0 24px 48px' }}
      >
        <Routes>
          <Route path="/" element={<LeadListPage />} />
          <Route path="/review" element={<DraftReviewPage />} />
        </Routes>
      </Content>
    </Layout>
  )
}
