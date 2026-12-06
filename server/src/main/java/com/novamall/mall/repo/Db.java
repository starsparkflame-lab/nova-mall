package com.novamall.mall.repo;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * 轻量数据访问门面：统一封装 EntityManager 的常用操作，
 * 避免为每张表写样板 Repository。
 */
@Component
public class Db {

    @PersistenceContext
    private EntityManager em;

    public EntityManager em() {
        return em;
    }

    public <T> List<T> all(Class<T> type) {
        return all(type, null);
    }

    public <T> List<T> all(Class<T> type, String orderBy) {
        String jpql = "select e from " + type.getSimpleName() + " e" + (orderBy == null || orderBy.isBlank() ? "" : " order by " + orderBy);
        return em.createQuery(jpql, type).getResultList();
    }

    public <T> List<T> query(String jpql, Class<T> type, Map<String, Object> params) {
        TypedQuery<T> q = em.createQuery(jpql, type);
        if (params != null) params.forEach(q::setParameter);
        return q.getResultList();
    }

    public <T> List<T> queryPage(String jpql, Class<T> type, Map<String, Object> params, int first, int max) {
        TypedQuery<T> q = em.createQuery(jpql, type);
        if (params != null) params.forEach(q::setParameter);
        q.setFirstResult(Math.max(0, first));
        q.setMaxResults(Math.max(1, max));
        return q.getResultList();
    }

    public long countQuery(String jpql, Map<String, Object> params) {
        var q = em.createQuery(jpql, Long.class);
        if (params != null) params.forEach(q::setParameter);
        Long v = q.getSingleResult();
        return v == null ? 0 : v;
    }

    public <T> T find(Class<T> type, Object id) {
        return id == null ? null : em.find(type, id);
    }

    public <T> T save(T entity) {
        return em.merge(entity);
    }

    public <T> List<T> saveAll(List<T> entities) {
        entities.forEach(this::save);
        return entities;
    }

    public void remove(Object entity) {
        if (entity == null) return;
        em.remove(em.contains(entity) ? entity : em.merge(entity));
    }

    public <T> long count(Class<T> type) {
        return countQuery("select count(e) from " + type.getSimpleName() + " e", null);
    }

    public boolean isEmpty(Class<?> type) {
        return count(type) == 0;
    }
}

