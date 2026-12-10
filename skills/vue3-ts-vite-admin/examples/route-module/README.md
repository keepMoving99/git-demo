# Route Module Example

学习目标：让 AI 按动态路由模块生成菜单页和详情页。

标准结构：

```ts
{
  path: '/example',
  name: 'example',
  component: Layout,
  redirect: '/example/exampleManagement',
  meta: {
    dropDown: false,
    title: '示例管理',
    icon: 'menu_dict',
    rank: 1
  },
  children: [
    {
      path: '/example/exampleManagement',
      name: 'exampleManagementIndex',
      component: () => import('@/views/Example/exampleManagement.vue'),
      meta: {
        hidden: false,
        title: '示例列表',
        activeMenu: '/example/exampleManagement',
        icon: 'menu_dict',
        menuName: 'example-exampleManagementIndex'
      }
    },
    {
      path: '/example/exampleDetail',
      name: 'exampleDetailIndex',
      component: () => import('@/views/Example/exampleDetail.vue'),
      meta: {
        hidden: true,
        title: '示例详情',
        activeMenu: '/example/exampleManagement',
        icon: 'menu_dict',
        menuName: 'example-exampleManagementIndex-exampleDetailIndex'
      }
    }
  ]
}
```
