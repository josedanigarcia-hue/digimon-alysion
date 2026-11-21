package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.UserCard;
import com.alysion.tcg_api.model.UserCardId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface CollectionRepository extends JpaRepository<UserCard, UserCardId> {

    List<UserCard> findByIdUserIdOrderByIdCardIdAsc(Integer userId);

    Optional<UserCard> findByIdUserIdAndIdCardId(Integer userId, Integer cardId);
}
